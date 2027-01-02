import { describe, it, expect } from 'vitest';
import { PlayerInputState } from '@cs16/shared';
import { BasicPhysicsEngine } from '../src/engine/mapAndPhysics';
import { BotBrainManager } from '../src/gameplay/botAi';
import { MatchEngine } from '../src/gameplay/matchEngine';

const noopCallbacks = {
  onSound: () => {},
  onImpact: () => {},
  onRecoilKick: () => {},
};

function makeInput(overrides: Partial<PlayerInputState> = {}): PlayerInputState {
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

describe('MatchEngine state-machine boundary fixes', () => {
  it('blocks equipment purchase in LOBBY and MATCH_END phases', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);

    // Initially in LOBBY
    expect(engine.getSnapshot().phase).toBe('LOBBY');
    const lobbyRes = engine.buyEquipment('kevlar');
    expect(lobbyRes.ok).toBe(false);
    expect(lobbyRes.reason).toBe('Not in round');

    // Start a 1-round match and force MATCH_END
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, maxRounds: 1, freezeTimeSec: 0.05 });
    engine.toggleBuyMenu(true);
    engine.tick(0.1, makeInput(), noopCallbacks);
    expect(engine.getSnapshot().phase).toBe('LIVE');

    // Eliminate all Ts to end round 1 -> after 5s transitions to MATCH_END
    for (const a of engine.getSnapshot().actors) {
      if (a.team === 'T') {
        a.alive = false;
        a.hp = 0;
      }
    }
    engine.tick(0.1, makeInput(), noopCallbacks);
    expect(engine.getSnapshot().phase).toBe('ROUND_END');
    engine.tick(5.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    expect(snap.phase).toBe('MATCH_END');
    expect(snap.buyMenuOpen).toBe(false);
    expect(snap.pauseMenuOpen).toBe(false);
    expect(engine.buyEquipment('kevlar').ok).toBe(false);
  });

  it('drops C4 on ground instead of deleting it when bot count shrinks mid-LIVE round', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 3, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);
    expect(engine.getSnapshot().phase).toBe('LIVE');

    const snap = engine.getSnapshot();
    const tBots = snap.actors.filter((a) => a.team === 'T' && !a.isPlayer);
    const lastTBot = tBots[tBots.length - 1];
    // Force last T bot to be the C4 carrier so shrinking botsPerTeam removes it
    snap.bomb.carrierId = lastTBot.id;
    lastTBot.position = { x: 12, y: 0, z: -8 };

    engine.updateSettings({ botsPerTeam: 1 });
    expect(snap.bomb.carrierId).toBeNull();
    expect(snap.bomb.droppedPosition).toEqual({ x: 12, y: 0, z: -8 });
  });

  it('requires vertical proximity (dy <= 2.2) to defuse planted C4', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const player = snap.actors.find((a) => a.isPlayer)!;
    snap.phase = 'BOMB_PLANTED';
    snap.phaseTimeRemainingSec = 30;
    snap.bomb.planted = true;
    snap.bomb.position = { x: 0, y: 0, z: 0 };

    // Same XZ but far above (dy = 5) -> must NOT start defusing
    player.position = { x: 0, y: 5, z: 0 };
    engine.tick(0.05, makeInput({ use: true }), noopCallbacks);
    expect(snap.bomb.defusingActorId).toBeNull();

    // Same elevation -> defuse starts normally
    player.position = { x: 0, y: 0.5, z: 0 };
    engine.tick(0.05, makeInput({ use: true }), noopCallbacks);
    expect(snap.bomb.defusingActorId).toBe(player.id);
    expect(snap.bomb.defuseProgress).toBeGreaterThan(0);
  });

  it('applies wallbang penetration damage attenuation and preserves elevated smoke height', () => {
    const physics = new BasicPhysicsEngine();
    const origRaycast = physics.raycastWorldAndActors.bind(physics);

    // Stub a penetrated hit through a wooden crate (penetrationScale = 0.5)
    let penetratedMode = false;
    physics.raycastWorldAndActors = (...args) => {
      const target = args[4].find((a) => a.team === 'T' && a.alive);
      if (target) {
        return {
          hit: true,
          distance: 10,
          point: { x: target.position.x, y: target.position.y + 1.2, z: target.position.z },
          normal: { x: 0, y: 0, z: 1 },
          actorId: target.id,
          hitbox: 'chest',
          penetrated: penetratedMode,
          penetrationScale: penetratedMode ? 0.5 : 1.0,
          wallEntryPoint: penetratedMode ? { x: 0, y: 1.2, z: 5 } : undefined,
        };
      }
      return origRaycast(...args);
    };

    const engine = new MatchEngine(physics);
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const tBot = engine.getSnapshot().actors.find((a) => a.team === 'T')!;
    const impacts: Array<{ kind: string }> = [];

    // Direct shot
    penetratedMode = false;
    tBot.hp = 100;
    engine.tick(0.05, makeInput({ fire: true }), {
      ...noopCallbacks,
      onImpact: (fx) => impacts.push({ kind: fx.kind }),
    });
    const directDmg = 100 - tBot.hp;

    // Penetrated shot (after fire cooldown)
    penetratedMode = true;
    tBot.hp = 100;
    engine.tick(0.5, makeInput({ fire: false }), noopCallbacks);
    engine.tick(0.05, makeInput({ fire: true }), {
      ...noopCallbacks,
      onImpact: (fx) => impacts.push({ kind: fx.kind }),
    });
    const wallbangDmg = 100 - tBot.hp;

    expect(directDmg).toBeGreaterThan(0);
    expect(wallbangDmg).toBeLessThan(directDmg);
    expect(impacts.some((i) => i.kind === 'wall')).toBe(true);

    // Verify smoke deployed on elevated A-site deck (y=1.6) keeps elevated Y instead of clamping to y=0
    const player = engine.getSnapshot().actors.find((a) => a.isPlayer)!;
    player.money = 2000;
    expect(engine.buyWeapon('smokegrenade').ok).toBe(true);
    engine.selectSlot(5);
    player.position = { x: 37, y: 1.6, z: -37 };
    // Release trigger & clear fire cooldown before throwing utility straight down onto the deck
    engine.tick(0.5, makeInput({ fire: false }), noopCallbacks);
    engine.tick(0.05, makeInput({ fire: true, pitch: -1.45 }), noopCallbacks);
    for (let i = 0; i < 45; i++) {
      engine.tick(0.05, makeInput(), noopCallbacks);
    }
    const clouds = engine.getSmokeClouds();
    expect(clouds.length).toBeGreaterThanOrEqual(1);
    expect(clouds[0].position.y).toBeGreaterThan(1.0);
  });

  it('clears C4 explosion victim states (scope/buyMenu/defuse/killFeed) and bounds grenades thrown near walls', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const player = snap.actors.find((a) => a.isPlayer)!;
    const tBot = snap.actors.find((a) => a.team === 'T')!;

    // 1. Test grenade thrown while pressed flush against a solid wall does not spawn inside the wall
    player.money = 3000;
    expect(engine.buyWeapon('hegrenade').ok).toBe(true);
    engine.selectSlot(5);
    // mid_frame_l is x: -10..-6, z: -2..0; stand right in front at z = 0.45 facing -Z (yaw = 0)
    player.position = { x: -8, y: 0, z: 0.45 };
    engine.tick(0.05, makeInput({ fire: true, yaw: 0, pitch: 0 }), noopCallbacks);
    const thrown = engine.getGrenades();
    expect(thrown.length).toBe(1);
    expect(thrown[0].position.z).toBeGreaterThan(0);

    // Step grenade flying high toward outer map perimeter: must remain within world bounds
    thrown[0].position = { x: 52, y: 12, z: 0 };
    thrown[0].velocity = { x: 40, y: 0, z: 0 };
    physics.stepGrenades(thrown, 0.05, 0.1);
    expect(thrown[0].position.x).toBeLessThanOrEqual(physics.getMap().bounds.maxX - 2);
    expect(thrown[0].velocity.x).toBeLessThan(0);

    // Verify quick-switch after throwing last grenade has a valid previousSlot (not stale slot 5)
    expect(player.weapons[5]).toBeUndefined();
    expect(player.activeSlot).toBe(2);
    expect(player.previousSlot).toBe(3);

    // 2. Test C4 detonation kills player cleanly via handleActorDeath: closes buy menu, clears scope/defuse, logs Bomb killFeed
    player.position = { x: 0, y: 0, z: 0 };
    player.hp = 100;
    player.alive = true;
    player.scopeLevel = 2;
    player.flashBlindUntil = 99;
    tBot.position = { x: -45, y: 0, z: 50 };
    snap.phase = 'BOMB_PLANTED';
    snap.phaseTimeRemainingSec = 0.02;
    snap.bomb.planted = true;
    snap.bomb.position = { x: 0, y: 0, z: 0 };
    snap.bomb.defusingActorId = player.id;
    snap.bomb.defuseProgress = 0.7;
    snap.buyMenuOpen = true;

    engine.tick(0.05, makeInput(), noopCallbacks);

    expect(snap.phase).toBe('ROUND_END');
    expect(player.alive).toBe(false);
    expect(player.scopeLevel).toBe(0);
    expect(player.flashBlindUntil).toBe(0);
    expect(snap.buyMenuOpen).toBe(false);
    expect(snap.bomb.defusingActorId).toBeNull();
    expect(snap.bomb.defuseProgress).toBe(0);
    expect(snap.killFeed[0]?.killerName).toBe('Bomb');
    expect(snap.killFeed[0]?.weaponId).toBe('c4');
  });

  it('requires vertical proximity (dy <= 2.2) to pick up dropped C4 and clears transient HUD markers on round reset', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    engine.startMatch({ playerTeam: 'T', botsPerTeam: 1, maxRounds: 4, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const player = snap.actors.find((a) => a.isPlayer)!;
    const ctBot = snap.actors.find((a) => a.team === 'CT')!;

    // Drop C4 on elevated deck (y = 3.0) and stand directly underneath at y = 0
    delete player.weapons[4];
    snap.bomb.carrierId = null;
    snap.bomb.droppedPosition = { x: 10, y: 3.0, z: -10 };
    player.position = { x: 10, y: 0, z: -10 };
    engine.tick(0.05, makeInput(), noopCallbacks);
    expect(snap.bomb.carrierId).toBeNull();
    expect(snap.bomb.droppedPosition).not.toBeNull();

    // Move onto same elevation (dy = 0.5) -> C4 is picked up
    player.position = { x: 10, y: 2.5, z: -10 };
    engine.tick(0.05, makeInput(), noopCallbacks);
    expect(snap.bomb.carrierId).toBe(player.id);
    expect(snap.bomb.droppedPosition).toBeNull();

    // Seed stale hitMarker/damageIndicator and finish round 1 -> round 2 must reset them
    snap.hitMarkerUntil = 999;
    snap.hitMarkerHeadshot = true;
    snap.damageIndicatorAngle = 1.2;
    snap.damageIndicatorUntil = 999;
    ctBot.alive = false;
    ctBot.hp = 0;
    engine.tick(0.1, makeInput(), noopCallbacks);
    expect(snap.phase).toBe('ROUND_END');
    engine.tick(5.1, makeInput(), noopCallbacks);

    expect(snap.roundNumber).toBe(2);
    expect(snap.phase).toBe('FREEZE');
    expect(snap.hitMarkerUntil).toBe(0);
    expect(snap.hitMarkerHeadshot).toBe(false);
    expect(snap.damageIndicatorAngle).toBeNull();
    expect(snap.damageIndicatorUntil).toBe(0);
  });

  it('blocks pause menu during LOBBY/MATCH_END and avoids false bot anti-stuck trigger on round 2+', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);

    // Pause menu must not open in LOBBY
    engine.setPauseMenuOpen(true);
    expect(engine.getSnapshot().pauseMenuOpen).toBe(false);

    // Run a 1-round match into MATCH_END with scoreboard open
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, maxRounds: 1, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);
    engine.setScoreboardOpen(true);
    for (const a of engine.getSnapshot().actors) {
      if (a.team === 'T') {
        a.alive = false;
        a.hp = 0;
      }
    }
    engine.tick(0.1, makeInput(), noopCallbacks);
    engine.tick(5.1, makeInput(), noopCallbacks);

    expect(engine.getSnapshot().phase).toBe('MATCH_END');
    expect(engine.getSnapshot().scoreboardOpen).toBe(false);
    engine.setPauseMenuOpen(true);
    expect(engine.getSnapshot().pauseMenuOpen).toBe(false);

    // BotBrainManager: first tick of round 2 at high nowSec (e.g., 120s) must NOT immediately trigger unstick
    const brain = new BotBrainManager();
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 2, maxRounds: 4, freezeTimeSec: 0.05 });
    const actors = engine.getSnapshot().actors;
    const tBot = actors.find((a) => a.team === 'T' && !a.isPlayer)!;
    brain.resetForRound(2, actors, physics.getMap());

    const input = brain.decideBotInput(tBot, {
      phase: 'LIVE',
      roundNumber: 2,
      difficulty: 'normal',
      nowSec: 120,
      dt: 0.05,
      actors,
      bomb: engine.getSnapshot().bomb,
      smokes: [],
      physics,
      map: physics.getMap(),
      buyCallbacks: {
        buyWeaponForActor: () => false,
        buyEquipmentForActor: () => false,
        selectSlotForActor: () => {},
      },
    });
    const mem = (brain as unknown as { memories: Map<string, { unstickUntil: number; stuckCheckAt: number; nextGrenadeAt: number }> }).memories.get(tBot.id)!;
    expect(mem.unstickUntil).toBe(0);
    expect(mem.stuckCheckAt).toBeGreaterThan(120);
    expect(mem.nextGrenadeAt).toBeGreaterThan(120);
    expect(input.jump).toBe(false);
  });

  it('enforces vertical bomb-site bounds for C4 planting and fair pricing for helmet-replenish & ammo-refill', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    const siteA = physics.getMap().bombSites.find((s) => s.id === 'A')!;

    engine.startMatch({ playerTeam: 'T', botsPerTeam: 1, maxRounds: 4, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const player = snap.actors.find((a) => a.isPlayer)!;
    const ctBot = snap.actors.find((a) => a.team === 'CT')!;
    ctBot.position = { x: -45, y: 0, z: -50 };

    // 1. Ammo refill when already full must return ok: false ('Ammo full')
    expect(engine.buyEquipment('ammo')).toEqual({ ok: false, reason: 'Ammo full' });
    player.weapons[2]!.ammoReserve = 10;
    expect(engine.buyEquipment('ammo')).toEqual({ ok: true });
    expect(player.weapons[2]!.ammoReserve).toBeGreaterThan(10);

    // 2. Helmet + damaged Kevlar replenish should charge $650 (not $1000)
    player.money = 2000;
    player.armor = 60;
    player.hasHelmet = true;
    expect(engine.buyEquipment('kevlarHelmet')).toEqual({ ok: true });
    expect(player.armor).toBe(100);
    expect(player.money).toBe(2000 - 650);

    // 3. C4 planting on elevated Site A (minY = 1.4) must reject y = 0 underneath the deck
    player.weapons[4] = { id: 'c4', ammoInMag: 1, ammoReserve: 0 };
    snap.bomb.carrierId = player.id;
    engine.selectSlot(4);
    player.position = { x: siteA.center.x, y: 0, z: siteA.center.z };
    player.velocity = { x: 0, y: 0, z: 0 };
    player.grounded = true;
    // Bypass stepActorMovement deck-lift by checking plant intent via direct position below minY (y = 0.5)
    player.position = { x: siteA.minX + 0.5, y: -1.0, z: siteA.minZ + 0.5 };
    // Simulate a tick at an out-of-bounds Y (above maxY = 5.5) where deck-lift won't pull down
    player.position = { x: siteA.center.x, y: 6.5, z: siteA.center.z };
    player.grounded = true;
    engine.tick(0.05, makeInput({ fire: true }), noopCallbacks);
    expect(snap.bomb.plantingActorId).toBeNull();
    expect(snap.bomb.plantProgress).toBe(0);

    // Standing on the Site A deck (y = 1.6) starts planting normally
    player.position = { x: siteA.center.x, y: siteA.center.y, z: siteA.center.z };
    player.velocity = { x: 0, y: 0, z: 0 };
    player.grounded = true;
    engine.tick(0.05, makeInput({ fire: true }), noopCallbacks);
    expect(snap.bomb.plantingActorId).toBe(player.id);
    expect(snap.bomb.plantProgress).toBeGreaterThan(0);
  });

  it('ignores non-finite/non-positive tick dt, cancels defuse on fire, and keeps valid post-plant previousSlot', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    const siteB = physics.getMap().bombSites.find((s) => s.id === 'B')!;

    engine.startMatch({ playerTeam: 'T', botsPerTeam: 1, maxRounds: 4, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const player = snap.actors.find((a) => a.isPlayer)!;
    const ctBot = snap.actors.find((a) => a.team === 'CT')!;
    ctBot.position = { x: 40, y: 0, z: 40 };

    // 1. Non-finite or <=0 dt must be ignored without poisoning phaseTimeRemainingSec
    const beforeTime = snap.phaseTimeRemainingSec;
    engine.tick(Number.NaN, makeInput(), noopCallbacks);
    engine.tick(Number.POSITIVE_INFINITY, makeInput(), noopCallbacks);
    engine.tick(0, makeInput(), noopCallbacks);
    engine.tick(-0.5, makeInput(), noopCallbacks);
    expect(Number.isFinite(snap.phaseTimeRemainingSec)).toBe(true);
    expect(snap.phaseTimeRemainingSec).toBe(beforeTime);

    // 2. Plant C4 after quick-switching from pistol -> C4; post-plant previousSlot must not stay on deleted slot 4
    player.weapons[4] = { id: 'c4', ammoInMag: 1, ammoReserve: 0 };
    snap.bomb.carrierId = player.id;
    engine.selectSlot(2);
    engine.selectSlot(4);
    player.previousSlot = 4; // simulate stale previousSlot edge case
    player.position = { ...siteB.center };
    player.velocity = { x: 0, y: 0, z: 0 };
    player.grounded = true;
    for (let i = 0; i < 35; i++) {
      engine.tick(0.1, makeInput({ fire: true }), noopCallbacks);
      if (snap.phase === 'BOMB_PLANTED') break;
    }
    expect(snap.phase).toBe('BOMB_PLANTED');
    expect(player.weapons[4]).toBeUndefined();
    expect(player.activeSlot).toBe(2);
    expect(player.previousSlot).toBe(3);
    engine.quickSwitchSlot();
    expect(player.activeSlot).toBe(3);

    // 3. CT player firing while holding E (use) must cancel defuse cleanly instead of shooting while defusing
    const ctEngine = new MatchEngine(new BasicPhysicsEngine());
    ctEngine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, maxRounds: 4, freezeTimeSec: 0.05 });
    ctEngine.tick(0.1, makeInput(), noopCallbacks);
    const ctSnap = ctEngine.getSnapshot();
    const ctPlayer = ctSnap.actors.find((a) => a.isPlayer)!;
    const tBot = ctSnap.actors.find((a) => a.team === 'T')!;
    tBot.position = { x: -45, y: 0, z: 50 };
    ctSnap.phase = 'BOMB_PLANTED';
    ctSnap.phaseTimeRemainingSec = 30;
    ctSnap.bomb.planted = true;
    ctSnap.bomb.position = { ...siteB.center };
    ctPlayer.position = { ...siteB.center };
    ctPlayer.velocity = { x: 0, y: 0, z: 0 };
    ctPlayer.money = 6000;
    expect(ctEngine.buyWeapon('awp').ok).toBe(true);
    ctEngine.selectSlot(1);

    // Hold E without firing -> defusing begins, and altFire scoping is suppressed mid-defuse
    ctEngine.tick(0.2, makeInput({ use: true, altFire: true }), noopCallbacks);
    expect(ctSnap.bomb.defusingActorId).toBe(ctPlayer.id);
    expect(ctSnap.bomb.defuseProgress).toBeGreaterThan(0);
    expect(ctPlayer.scopeLevel).toBe(0);

    // Press fire while still holding E -> defuse is interrupted immediately
    ctEngine.tick(0.05, makeInput({ use: true, fire: true }), noopCallbacks);
    expect(ctSnap.bomb.defusingActorId).toBeNull();
    expect(ctSnap.bomb.defuseProgress).toBe(0);
  });

  it('blocks duplicate full-ammo weapon re-buy, ROUND_END purchases, knife wallbangs, and applies HE armor bleed-through', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, maxRounds: 4, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const player = snap.actors.find((a) => a.isPlayer)!;
    const tBot = snap.actors.find((a) => a.team === 'T')!;

    // 1. Re-buying an already-owned full-ammo primary weapon must fail without deducting money
    player.money = 10000;
    expect(engine.buyWeapon('m4a1')).toEqual({ ok: true });
    const moneyAfterFirstBuy = player.money;
    expect(engine.buyWeapon('m4a1')).toEqual({ ok: false, reason: 'Already owned' });
    expect(player.money).toBe(moneyAfterFirstBuy);

    // 2. Knife slash through penetrable mid wooden door must NOT wallbang an enemy behind it
    // mid_door_l is x: -6..-1.05, z: -1.6..-0.4 (penetrable: true); stand outside z=-0.4 with actor radius 0.36
    engine.selectSlot(3);
    player.position = { x: -3.5, y: 0, z: 0.0 };
    player.velocity = { x: 0, y: 0, z: 0 };
    tBot.position = { x: -3.5, y: 0, z: -2.0 };
    tBot.velocity = { x: 0, y: 0, z: 0 };
    tBot.hp = 100;
    const wallImpacts: string[] = [];
    engine.tick(0.05, makeInput({ fire: true, yaw: 0, pitch: 0 }), {
      ...noopCallbacks,
      onImpact: (fx) => wallImpacts.push(fx.kind),
    });
    expect(tBot.hp).toBe(100);
    expect(wallImpacts).toContain('wall');

    // 3. HE grenade armor bleed-through: 1 AP must take more HP damage than 100 AP
    tBot.position = { x: 0, y: 0, z: -10 };
    player.position = { x: 0, y: 0, z: 10 };
    const detonate = (
      engine as unknown as {
        handleGrenadeDetonation: (
          g: {
            id: string;
            kind: 'hegrenade';
            ownerId: string;
            ownerTeam: 'CT';
            position: { x: number; y: number; z: number };
            velocity: { x: number; y: number; z: number };
            detonateAt: number;
            detonated: boolean;
          },
          cb: typeof noopCallbacks
        ) => void;
      }
    ).handleGrenadeDetonation.bind(engine);

    const makeHe = () => ({
      id: 'he_test',
      kind: 'hegrenade' as const,
      ownerId: player.id,
      ownerTeam: 'CT' as const,
      position: { x: 0, y: 1.0, z: -10 },
      velocity: { x: 0, y: 0, z: 0 },
      detonateAt: 0,
      detonated: true,
    });

    tBot.hp = 100;
    tBot.armor = 100;
    detonate(makeHe(), noopCallbacks);
    const dmgFullArmor = 100 - tBot.hp;

    tBot.alive = true;
    tBot.hp = 100;
    tBot.armor = 1;
    detonate(makeHe(), noopCallbacks);
    const dmgLowArmor = 100 - tBot.hp;
    expect(tBot.armor).toBe(0);
    expect(dmgLowArmor).toBeGreaterThan(dmgFullArmor);

    // 4. Purchases during ROUND_END must be rejected
    tBot.alive = false;
    tBot.hp = 0;
    engine.tick(0.05, makeInput(), noopCallbacks);
    expect(snap.phase).toBe('ROUND_END');
    player.money = 10000;
    expect(engine.buyWeapon('awp')).toEqual({ ok: false, reason: 'Not in round' });
    expect(engine.buyEquipment('kevlar')).toEqual({ ok: false, reason: 'Not in round' });
    expect(player.money).toBe(10000);
  });

  it('requires real bot use-intent to defuse C4 (ignoring combat crouch) and clamps invalid MatchSettings', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    const siteB = physics.getMap().bombSites.find((s) => s.id === 'B')!;

    // 1. Invalid / non-finite MatchSettings must be sanitized instead of poisoning round timers or counts
    engine.startMatch({
      playerTeam: 'T',
      botsPerTeam: Number.NaN,
      maxRounds: -5,
      freezeTimeSec: Number.POSITIVE_INFINITY,
      roundTimeSec: 0,
      bombFuseSec: -10,
    });
    const sanitized = engine.getSnapshot().settings;
    expect(sanitized.botsPerTeam).toBe(5);
    expect(sanitized.maxRounds).toBe(1);
    expect(Number.isFinite(sanitized.freezeTimeSec)).toBe(true);
    expect(sanitized.roundTimeSec).toBe(5);
    expect(sanitized.bombFuseSec).toBe(1);

    // 2. CT bot crouching right next to planted C4 while fighting an enemy must NOT defuse without use=true
    engine.startMatch({
      playerTeam: 'T',
      botsPerTeam: 1,
      maxRounds: 4,
      freezeTimeSec: 0.05,
      bombFuseSec: 40,
    });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const tPlayer = snap.actors.find((a) => a.isPlayer)!;
    const ctBot = snap.actors.find((a) => a.team === 'CT')!;

    snap.phase = 'BOMB_PLANTED';
    snap.phaseTimeRemainingSec = 30;
    snap.bomb.planted = true;
    snap.bomb.site = 'B';
    snap.bomb.position = { ...siteB.center };
    snap.bomb.remainingSec = 30;

    // Place CT bot right on the bomb, crouched, facing visible T player 5m away -> bot chooses combat (use=false)
    ctBot.position = { ...siteB.center };
    ctBot.crouching = true;
    ctBot.yaw = 0; // facing -Z
    tPlayer.position = { x: siteB.center.x, y: siteB.center.y, z: siteB.center.z - 5 };
    engine.tick(0.05, makeInput(), noopCallbacks);
    expect(snap.bomb.defusingActorId).toBeNull();
    expect(snap.bomb.defuseProgress).toBe(0);

    // Move T player far out of sight so CT bot intentionally engages defusal (use=true)
    tPlayer.position = { x: 42, y: 0, z: 45 };
    engine.tick(0.05, makeInput(), noopCallbacks);
    expect(snap.bomb.defusingActorId).toBe(ctBot.id);
    expect(snap.bomb.defuseProgress).toBeGreaterThan(0);
  });

  it('resets C4 plant/defuse progress on round end and routes elevated C4 defusers via waypoints', () => {
    const physics = new BasicPhysicsEngine();
    const map = physics.getMap();
    const siteA = map.bombSites.find((s) => s.id === 'A')!;
    const engine = new MatchEngine(physics);

    // 1. Ending a LIVE round mid-plant (e.g. round timer expiry) must zero plantingActorId & plantProgress
    engine.startMatch({
      playerTeam: 'T',
      botsPerTeam: 1,
      maxRounds: 4,
      freezeTimeSec: 0.05,
      roundTimeSec: 5,
    });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const tPlayer = snap.actors.find((a) => a.isPlayer)!;
    const ctBot = snap.actors.find((a) => a.team === 'CT')!;
    ctBot.position = { x: -45, y: 0, z: -50 };
    tPlayer.weapons[4] = { id: 'c4', ammoInMag: 1, ammoReserve: 0 };
    snap.bomb.carrierId = tPlayer.id;
    engine.selectSlot(4);
    tPlayer.position = { ...siteA.center };
    tPlayer.velocity = { x: 0, y: 0, z: 0 };
    tPlayer.grounded = true;

    engine.tick(0.2, makeInput({ fire: true }), noopCallbacks);
    expect(snap.bomb.plantingActorId).toBe(tPlayer.id);
    expect(snap.bomb.plantProgress).toBeGreaterThan(0);

    // Expire round timer while player is still mid-plant -> endRound clears plant progress
    snap.phaseTimeRemainingSec = 0.02;
    engine.tick(0.05, makeInput({ fire: true }), noopCallbacks);
    expect(snap.phase).toBe('ROUND_END');
    expect(snap.bomb.plantingActorId).toBeNull();
    expect(snap.bomb.plantProgress).toBe(0);
    expect(snap.bomb.defusingActorId).toBeNull();
    expect(snap.bomb.defuseProgress).toBe(0);

    // 2. Completing full kit defuse must also reset defuseProgress to 0 on ROUND_END
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, maxRounds: 4, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);
    const snap2 = engine.getSnapshot();
    const ct2 = snap2.actors.find((a) => a.isPlayer)!;
    const t2 = snap2.actors.find((a) => a.team === 'T')!;
    ct2.hasDefuseKit = true;
    ct2.position = { ...siteA.center };
    t2.position = { x: -45, y: 0, z: 50 };
    snap2.phase = 'BOMB_PLANTED';
    snap2.phaseTimeRemainingSec = 30;
    snap2.bomb.planted = true;
    snap2.bomb.site = 'A';
    snap2.bomb.position = { ...siteA.center };
    for (let i = 0; i < 110; i++) {
      engine.tick(0.05, makeInput({ use: true }), noopCallbacks);
      if (engine.getSnapshot().phase === 'ROUND_END') break;
    }
    expect(engine.getSnapshot().phase).toBe('ROUND_END');
    expect(snap2.bomb.defusingActorId).toBeNull();
    expect(snap2.bomb.defuseProgress).toBe(0);

    // 3. CT bot below an elevated C4 (dy = 3.0 > 2.2) within 12m XZ must route via waypoints rather than beelining directly into the wall/deck
    const brain = new BotBrainManager();
    const ctLow = { ...ct2, id: 'ct_low', isPlayer: false, alive: true, hp: 100, position: { x: siteA.center.x - 4, y: 0, z: siteA.center.z + 5 } };
    const tFar = { ...t2, id: 't_far', isPlayer: false, alive: true, hp: 100, position: { x: -45, y: 0, z: 50 } };
    brain.resetForRound(1, [ctLow, tFar], map);
    const goal = (
      brain as unknown as {
        computeMoveGoal: (bot: typeof ctLow, mem: unknown, ctx: unknown) => { x: number; y: number; z: number } | null;
        memories: Map<string, unknown>;
      }
    ).computeMoveGoal(ctLow, (brain as unknown as { memories: Map<string, unknown> }).memories.get(ctLow.id), {
      phase: 'BOMB_PLANTED',
      roundNumber: 1,
      difficulty: 'normal',
      nowSec: 10,
      dt: 0.05,
      actors: [ctLow, tFar],
      bomb: {
        ...snap2.bomb,
        planted: true,
        site: 'A',
        position: { x: siteA.center.x, y: 3.0, z: siteA.center.z },
      },
      smokes: [],
      physics,
      map,
      buyCallbacks: {
        buyWeaponForActor: () => false,
        buyEquipmentForActor: () => false,
        selectSlotForActor: () => {},
      },
    });
    expect(goal).not.toBeNull();
    expect(goal!.y).not.toBe(3.0);
  });
});
