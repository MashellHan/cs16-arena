import { describe, expect, it, vi } from 'vitest';
import { PlayerInputState, WEAPON_SPECS } from '@cs16/shared';
import { BasicPhysicsEngine, DUST_ARENA_MAP } from '../engine/mapAndPhysics';
import { BotBrainManager } from './botAi';
import { calculateBulletDamage } from './combat';
import { MatchEngine } from './matchEngine';

function idleInput(overrides: Partial<PlayerInputState> = {}): PlayerInputState {
  return {
    forward: 0,
    strafe: 0,
    jump: false,
    crouch: false,
    walk: false,
    fire: false,
    altFire: false,
    reload: false,
    use: false,
    yaw: 0,
    pitch: 0,
    ...overrides,
  };
}

function makeCallbacks() {
  return {
    onSound: vi.fn(),
    onImpact: vi.fn(),
    onRecoilKick: vi.fn(),
  };
}

describe('MatchEngine & CS 1.6 Core Gameplay', () => {
  it('enforces FREEZE phase movement lock and transitions to LIVE', () => {
    const physics = new BasicPhysicsEngine();
    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 2, freezeTimeSec: 1.0 });

    const player = match.getSnapshot().actors.find((a) => a.isPlayer)!;
    const startX = player.position.x;
    const startZ = player.position.z;
    const cb = makeCallbacks();

    match.tick(0.5, idleInput({ forward: 1, fire: true }), cb);
    expect(match.getSnapshot().phase).toBe('FREEZE');
    expect(player.position.x).toBe(startX);
    expect(player.position.z).toBe(startZ);

    match.tick(0.6, idleInput({ forward: 1 }), cb);
    expect(match.getSnapshot().phase).toBe('LIVE');
  });

  it('handles weapon reload, AWP scope, USP silencer, and Glock burst alt-fire', () => {
    const physics = new BasicPhysicsEngine();
    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 1, freezeTimeSec: 0.1 });
    const cb = makeCallbacks();
    match.tick(0.2, idleInput(), cb);

    const player = match.getSnapshot().actors.find((a) => a.isPlayer)!;
    player.money = 10000;

    // USP silencer toggle + firing
    expect(player.weapons[2]?.id).toBe('usp');
    expect(player.weapons[2]?.silenced).toBe(true);
    match.tick(0.05, idleInput({ altFire: true }), cb);
    expect(player.weapons[2]?.silenced).toBe(false);

    // Fire 1 USP shot then reload
    match.tick(0.05, idleInput({ fire: true }), cb);
    expect(player.weapons[2]?.ammoInMag).toBe(11);
    expect(cb.onRecoilKick).toHaveBeenCalled();

    match.tick(0.05, idleInput({ reload: true }), cb);
    expect(player.reloadingUntil).toBeGreaterThan(0);
    // Advance past 2.2s reload time
    for (let i = 0; i < 25; i++) {
      match.tick(0.1, idleInput(), cb);
    }
    expect(player.weapons[2]?.ammoInMag).toBe(12);
    expect(player.weapons[2]?.ammoReserve).toBe(99);

    // Buy AWP and cycle scope 0 -> 1 -> 2 -> 0
    expect(match.buyWeapon('awp').ok).toBe(true);
    expect(player.scopeLevel).toBe(0);
    match.tick(0.05, idleInput({ altFire: true }), cb);
    expect(player.scopeLevel).toBe(1);
    match.tick(0.05, idleInput({ altFire: true }), cb);
    expect(player.scopeLevel).toBe(2);
    match.tick(0.05, idleInput({ altFire: true }), cb);
    expect(player.scopeLevel).toBe(0);
  });

  it('calculates armor penetration and headshot multipliers accurately', () => {
    const physics = new BasicPhysicsEngine();
    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 1 });
    const target = match.getSnapshot().actors.find((a) => !a.isPlayer)!;
    target.armor = 100;
    target.hasHelmet = true;

    const akHead = calculateBulletDamage(WEAPON_SPECS.ak47, 'head', 10, target);
    expect(akHead.hpDamage).toBeGreaterThanOrEqual(100);

    const m4Head = calculateBulletDamage(WEAPON_SPECS.m4a1, 'head', 10, target);
    expect(m4Head.hpDamage).toBeLessThan(100);
    expect(m4Head.hpDamage).toBeGreaterThan(80);

    target.hasHelmet = false;
    const m4HeadNoHelm = calculateBulletDamage(WEAPON_SPECS.m4a1, 'head', 10, target);
    expect(m4HeadNoHelm.hpDamage).toBeGreaterThanOrEqual(100);
  });

  it('supports T C4 planting and CT C4 defusing with Defuse Kit speed bonus', () => {
    const physics = new BasicPhysicsEngine();
    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'T', botsPerTeam: 2, freezeTimeSec: 0.1 });
    const cb = makeCallbacks();
    match.tick(0.2, idleInput(), cb);

    const snap = match.getSnapshot();
    const player = snap.actors.find((a) => a.isPlayer)!;
    const siteA = DUST_ARENA_MAP.bombSites[0];

    // Give player C4 and place on Site A
    player.weapons[4] = { id: 'c4', ammoInMag: 1, ammoReserve: 0 };
    snap.bomb.carrierId = player.id;
    player.position = { ...siteA.center };
    match.selectSlot(4);

    // Plant over 3.3s
    for (let i = 0; i < 34; i++) {
      match.tick(0.1, idleInput({ fire: true }), cb);
    }

    expect(snap.phase).toBe('BOMB_PLANTED');
    expect(snap.bomb.planted).toBe(true);
    expect(snap.bomb.site).toBe('A');
    expect(cb.onSound).toHaveBeenCalledWith(expect.objectContaining({ type: 'radio_bomb_planted' }));

    // Now move T far away and simulate a CT bot with Defuse Kit defusing
    player.position = { x: -45, y: 0, z: 55 };
    const ct = snap.actors.find((a) => a.team === 'CT' && a.alive)!;
    ct.hasDefuseKit = true;
    ct.position = { ...snap.bomb.position! };
    ct.velocity = { x: 0, y: 0, z: 0 };
    ct.crouching = true;

    // Position CT in defuse pose and advance 5.2s (kit = 5s)
    for (let i = 0; i < 60; i++) {
      ct.position = { ...snap.bomb.position! };
      ct.crouching = true;
      match.tick(0.1, idleInput(), cb);
      if (snap.phase === 'ROUND_END') break;
    }

    expect(snap.phase).toBe('ROUND_END');
    expect(snap.winnerTeam).toBe('CT');
    expect(snap.ctScore).toBe(1);
  });

  it('awards loss streak escalation and advances to next round preserving survivor gear', () => {
    const physics = new BasicPhysicsEngine();
    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 1, freezeTimeSec: 0.5 });
    const cb = makeCallbacks();
    match.tick(0.6, idleInput(), cb);

    const snap = match.getSnapshot();
    const ct = snap.actors.find((a) => a.team === 'CT')!;
    const t = snap.actors.find((a) => a.team === 'T')!;
    const tMoneyAfterBuy = t.money;

    ct.money = 5000;
    expect(match.buyWeapon('m4a1').ok).toBe(true);
    expect(match.buyEquipment('kevlar').ok).toBe(true);

    // Eliminate T to win round 1
    t.hp = 0;
    t.alive = false;
    match.tick(0.1, idleInput(), cb);

    expect(snap.phase).toBe('ROUND_END');
    expect(snap.winnerTeam).toBe('CT');
    expect(snap.tLossStreak).toBe(1);
    expect(t.money).toBe(tMoneyAfterBuy + 1400);

    // Advance 5.1s to finish ROUND_END and enter Round 2 FREEZE (0.5s freeze)
    for (let i = 0; i < 51; i++) {
      match.tick(0.1, idleInput(), cb);
    }

    expect(snap.roundNumber).toBe(2);
    expect(snap.phase).toBe('FREEZE');
    expect(ct.weapons[1]?.id).toBe('m4a1');
    expect(ct.armor).toBe(100);
    expect(t.alive).toBe(true);
    expect(t.hp).toBe(100);
  });

  it('spawns smoke clouds that block Bot AI line of sight', () => {
    const physics = new BasicPhysicsEngine();
    const brain = new BotBrainManager();
    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 2, freezeTimeSec: 0.1 });

    const snap = match.getSnapshot();
    const ctBot = snap.actors.find((a) => a.team === 'CT' && !a.isPlayer)!;
    const tBot = snap.actors.find((a) => a.team === 'T' && !a.isPlayer)!;

    ctBot.position = { x: 0, y: 0, z: -10 };
    ctBot.yaw = Math.PI; // looking toward +Z
    tBot.position = { x: 0, y: 0, z: 10 };

    const smokeMid = [{ id: 's1', position: { x: 0, y: 0, z: 0 }, radius: 4.5, expiresAt: 30 }];

    const inputWithSmoke = brain.decideBotInput(ctBot, {
      phase: 'LIVE',
      roundNumber: 1,
      difficulty: 'hard',
      nowSec: 5,
      dt: 0.05,
      actors: snap.actors,
      bomb: snap.bomb,
      smokes: smokeMid,
      physics,
      map: DUST_ARENA_MAP,
      buyCallbacks: {
        buyWeaponForActor: () => false,
        buyEquipmentForActor: () => false,
        selectSlotForActor: () => {},
      },
    });
    expect(inputWithSmoke.fire).toBe(false);
  });
});
