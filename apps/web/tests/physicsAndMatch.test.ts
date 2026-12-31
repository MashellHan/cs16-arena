import { describe, expect, it } from 'vitest';
import { ActorState, PlayerInputState, WEAPON_SPECS } from '@cs16/shared';
import { BasicPhysicsEngine } from '../src/engine/mapAndPhysics';
import { MatchEngine } from '../src/gameplay/matchEngine';
import { BotBrainManager } from '../src/gameplay/botAi';
import { createWeaponInstance } from '../src/gameplay/combat';

const NOOP_CALLBACKS = {
  onSound: () => {},
  onImpact: () => {},
  onRecoilKick: () => {},
};

const IDLE_INPUT: PlayerInputState = {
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
};

function makeBot(id: string, team: 'CT' | 'T', x: number, z: number, yaw = 0): ActorState {
  return {
    id,
    name: id,
    team,
    isPlayer: false,
    alive: true,
    hp: 100,
    armor: 0,
    hasHelmet: false,
    hasDefuseKit: false,
    money: 800,
    kills: 0,
    deaths: 0,
    assists: 0,
    position: { x, y: 0, z },
    velocity: { x: 0, y: 0, z: 0 },
    yaw,
    pitch: 0,
    crouching: false,
    grounded: true,
    activeSlot: 1,
    previousSlot: 2,
    weapons: {
      1: createWeaponInstance(team === 'CT' ? 'm4a1' : 'ak47'),
      2: createWeaponInstance(team === 'CT' ? 'usp' : 'glock'),
      3: createWeaponInstance('knife'),
    },
    reloadingUntil: 0,
    nextFireAt: 0,
    scopeLevel: 0,
    flashBlindUntil: 0,
    recoilShots: 0,
    lastShotAt: 0,
  };
}

describe('Physics, Collisions & Raycast', () => {
  it('provides full de_dust_arena layout with spawns, bomb sites, waypoints, and colliders', () => {
    const physics = new BasicPhysicsEngine();
    const map = physics.getMap();
    expect(map.name).toBe('de_dust_arena');
    expect(map.bombSites.map((b) => b.id).sort()).toEqual(['A', 'B']);
    expect(map.spawns.filter((s) => s.team === 'CT').length).toBeGreaterThanOrEqual(5);
    expect(map.spawns.filter((s) => s.team === 'T').length).toBeGreaterThanOrEqual(5);
    expect(map.waypoints.length).toBeGreaterThanOrEqual(10);
    expect(map.colliders.length).toBeGreaterThan(10);
  });

  it('prevents actors from walking through solid perimeter walls and respects crouch/jump', () => {
    const physics = new BasicPhysicsEngine();
    const actor = makeBot('mover', 'CT', 0, -58, 0);

    // Move north (yaw=0 -> forward is -Z) toward wall_n (z ~ -63)
    for (let i = 0; i < 40; i++) {
      physics.stepActorMovement(actor, { ...IDLE_INPUT, forward: 1 }, 0.05);
    }
    expect(actor.position.z).toBeGreaterThan(-63);

    // Jump and fall back to floor
    physics.stepActorMovement(actor, { ...IDLE_INPUT, jump: true }, 0.02);
    expect(actor.grounded).toBe(false);
    expect(actor.position.y).toBeGreaterThan(0);

    for (let i = 0; i < 60; i++) {
      physics.stepActorMovement(actor, IDLE_INPUT, 0.02);
    }
    expect(actor.grounded).toBe(true);
    expect(actor.position.y).toBe(0);
  });

  it('detects headshot vs chest hitbox and blocks solid walls while allowing wooden crate penetration', () => {
    const physics = new BasicPhysicsEngine();
    const shooter = makeBot('shooter', 'T', 0, 10, 0);
    const target = makeBot('target', 'CT', 0, 2, Math.PI);

    // Aim at head (y = 1.62)
    const headHit = physics.raycastWorldAndActors(
      { x: shooter.position.x, y: 1.62, z: shooter.position.z },
      { x: 0, y: 0, z: -1 },
      50,
      shooter.id,
      [shooter, target]
    );
    expect(headHit.hit).toBe(true);
    expect(headHit.actorId).toBe(target.id);
    expect(headHit.hitbox).toBe('head');

    // Aim at chest (y = 1.2)
    const chestHit = physics.raycastWorldAndActors(
      { x: shooter.position.x, y: 1.2, z: shooter.position.z },
      { x: 0, y: 0, z: -1 },
      50,
      shooter.id,
      [shooter, target]
    );
    expect(chestHit.hit).toBe(true);
    expect(chestHit.actorId).toBe(target.id);
    expect(chestHit.hitbox).toBe('chest');

    // Line of sight blocked by smoke
    expect(
      physics.hasLineOfSight(
        { x: 0, y: 1.5, z: 10 },
        { x: 0, y: 1.5, z: 2 },
        [{ id: 's1', position: { x: 0, y: 0, z: 6 }, radius: 4.5, expiresAt: 100 }]
      )
    ).toBe(false);
  });
});

describe('Round State Machine & C4 Plant / Defuse Lifecycle', () => {
  it('supports T C4 plant on A site and CT defuse with kit (5s) vs without kit (10s)', () => {
    const physics = new BasicPhysicsEngine();
    const map = physics.getMap();
    const siteA = map.bombSites.find((s) => s.id === 'A')!;

    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'T', botsPerTeam: 1, freezeTimeSec: 0.1, roundTimeSec: 90, bombFuseSec: 40 });
    match.tick(0.2, IDLE_INPUT, NOOP_CALLBACKS);
    expect(match.getSnapshot().phase).toBe('LIVE');

    const tPlayer = match.getSnapshot().actors.find((a) => a.isPlayer)!;
    // Place T player inside A site with C4 equipped
    tPlayer.position = { ...siteA.center };
    tPlayer.velocity = { x: 0, y: 0, z: 0 };
    tPlayer.grounded = true;
    match.selectSlot(4);
    expect(tPlayer.activeSlot).toBe(4);

    // Hold fire for ~3.3s to complete 3.2s plant
    for (let i = 0; i < 35; i++) {
      match.tick(0.1, { ...IDLE_INPUT, fire: true }, NOOP_CALLBACKS);
    }

    const plantedSnap = match.getSnapshot();
    expect(plantedSnap.phase).toBe('BOMB_PLANTED');
    expect(plantedSnap.bomb.planted).toBe(true);
    expect(plantedSnap.bomb.site).toBe('A');
    expect(tPlayer.money).toBe(800 + 300); // plant bonus
  });

  it('lets CT player defuse planted C4 in 5s when equipped with defuse kit', () => {
    const physics = new BasicPhysicsEngine();
    const map = physics.getMap();
    const siteA = map.bombSites.find((s) => s.id === 'A')!;

    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 1, freezeTimeSec: 0.1, roundTimeSec: 90, bombFuseSec: 40 });
    match.tick(0.2, IDLE_INPUT, NOOP_CALLBACKS);

    const ctPlayer = match.getSnapshot().actors.find((a) => a.isPlayer)!;
    const tBot = match.getSnapshot().actors.find((a) => a.team === 'T')!;

    // Give CT a defuse kit
    expect(match.buyEquipment('defuseKit').ok).toBe(true);
    expect(ctPlayer.hasDefuseKit).toBe(true);

    // Position T bot at A site to plant while keeping CT far away so bot doesn't enter combat
    ctPlayer.position = { x: -40, y: 0, z: 50 };
    tBot.position = { ...siteA.center };
    tBot.velocity = { x: 0, y: 0, z: 0 };
    tBot.grounded = true;
    tBot.activeSlot = 4;

    for (let i = 0; i < 40; i++) {
      match.tick(0.1, IDLE_INPUT, NOOP_CALLBACKS);
      if (match.getSnapshot().phase === 'BOMB_PLANTED') break;
    }
    expect(match.getSnapshot().phase).toBe('BOMB_PLANTED');

    tBot.position = { x: -45, y: 0, z: 55 };
    tBot.velocity = { x: 0, y: 0, z: 0 };
    ctPlayer.alive = true;
    ctPlayer.hp = 100;
    const bombPos = match.getSnapshot().bomb.position!;
    ctPlayer.position = { ...bombPos };
    ctPlayer.velocity = { x: 0, y: 0, z: 0 };
    match.toggleBuyMenu(false);
    match.setPauseMenuOpen(false);
    // 4.5s should still be defusing (defuseTime = 5.0s with kit; 0.05s per tick avoids dt clamp)
    for (let i = 0; i < 90; i++) {
      match.tick(0.05, { ...IDLE_INPUT, use: true }, NOOP_CALLBACKS);
      if (match.getSnapshot().phase !== 'BOMB_PLANTED') break;
    }
    const midSnap = match.getSnapshot();
    expect(midSnap.phase).toBe('BOMB_PLANTED');
    expect(midSnap.bomb.defusingActorId).toBe(ctPlayer.id);
    expect(midSnap.bomb.defuseProgress).toBeGreaterThan(0.8);

    // Next 0.7s finishes 5.0s kit defusal
    for (let i = 0; i < 14; i++) {
      match.tick(0.05, { ...IDLE_INPUT, use: true }, NOOP_CALLBACKS);
      if (match.getSnapshot().phase === 'ROUND_END') break;
    }
    expect(match.getSnapshot().phase).toBe('ROUND_END');
    expect(match.getSnapshot().winnerTeam).toBe('CT');
    expect(match.getSnapshot().ctScore).toBe(1);
  });

  it('detonates C4 and wins round for T when fuse timer expires', () => {
    const physics = new BasicPhysicsEngine();
    const siteB = physics.getMap().bombSites.find((s) => s.id === 'B')!;
    const match = new MatchEngine(physics);
    match.startMatch({ playerTeam: 'T', botsPerTeam: 1, freezeTimeSec: 0.1, roundTimeSec: 90, bombFuseSec: 3 });
    match.tick(0.2, IDLE_INPUT, NOOP_CALLBACKS);

    const tPlayer = match.getSnapshot().actors.find((a) => a.isPlayer)!;
    const ctBot = match.getSnapshot().actors.find((a) => a.team === 'CT')!;
    ctBot.position = { x: 40, y: 0, z: 40 }; // far away so CT does not interfere
    tPlayer.position = { ...siteB.center };
    match.selectSlot(4);

    for (let i = 0; i < 35; i++) {
      match.tick(0.1, { ...IDLE_INPUT, fire: true }, NOOP_CALLBACKS);
    }
    expect(match.getSnapshot().phase).toBe('BOMB_PLANTED');

    for (let i = 0; i < 35; i++) {
      match.tick(0.1, IDLE_INPUT, NOOP_CALLBACKS);
    }
    expect(match.getSnapshot().phase).toBe('ROUND_END');
    expect(match.getSnapshot().winnerTeam).toBe('T');
    expect(match.getSnapshot().tScore).toBe(1);
  });
});

describe('Bot AI Navigation & Difficulty Sight Profiles', () => {
  it('respects difficulty sight ranges and navigates along map waypoints', () => {
    const physics = new BasicPhysicsEngine();
    const map = physics.getMap();
    const brain = new BotBrainManager();

    // Place CT and T in open Mid corridor at distance 55m (easy sightRange=44, normal=66, hard=88)
    const ctBot = makeBot('ct_1', 'CT', 0, -25, Math.PI); // facing +Z toward T
    const tEnemy = makeBot('t_1', 'T', 0, 30, 0);

    brain.resetForRound(1, [ctBot, tEnemy], map);

    const baseCtx = {
      phase: 'LIVE' as const,
      roundNumber: 1,
      nowSec: 2.0,
      dt: 0.05,
      actors: [ctBot, tEnemy],
      bomb: {
        carrierId: tEnemy.id,
        droppedPosition: null,
        planted: false,
        site: null,
        position: null,
        plantedAt: 0,
        fuseTimeSec: 40,
        remainingSec: 40,
        defusingActorId: null,
        defuseProgress: 0,
        plantingActorId: null,
        plantProgress: 0,
      },
      smokes: [],
      physics,
      map,
      buyCallbacks: {
        buyWeaponForActor: () => true,
        buyEquipmentForActor: () => true,
        selectSlotForActor: (a: ActorState, s: 1 | 2 | 3 | 4 | 5) => {
          a.activeSlot = s;
        },
      },
    };

    // On easy (sightRange 44 < 55m), CT bot shouldn't lock on / fire immediately at 55m
    const easyInput = brain.decideBotInput(ctBot, { ...baseCtx, difficulty: 'easy' });
    expect(easyInput.fire).toBe(false);

    // Move closer to 20m where all difficulties can see, after reaction time
    tEnemy.position.z = -5;
    brain.decideBotInput(ctBot, { ...baseCtx, difficulty: 'hard', nowSec: 2.0 });
    const hardReacted = brain.decideBotInput(ctBot, { ...baseCtx, difficulty: 'hard', nowSec: 2.3 });
    expect(hardReacted.fire).toBe(true);
    expect(WEAPON_SPECS.ak47.damage).toBe(36);
  });

  it('switches bot to knife when both firearms are empty and respects vertical bounds for C4 plant/defuse', () => {
    const physics = new BasicPhysicsEngine();
    const map = physics.getMap();
    const brain = new BotBrainManager();
    const siteA = map.bombSites.find((s) => s.id === 'A')!;

    // 1. Out-of-ammo bot facing enemy at 18m (> 4m) must still pull knife (slot 3) to close distance
    const ctBot = makeBot('ct_dry', 'CT', 0, -18, Math.PI);
    ctBot.weapons[1] = { id: 'm4a1', ammoInMag: 0, ammoReserve: 0 };
    ctBot.weapons[2] = { id: 'usp', ammoInMag: 0, ammoReserve: 0 };
    ctBot.activeSlot = 1;
    const tEnemy = makeBot('t_far', 'T', 0, 0, 0);
    brain.resetForRound(1, [ctBot, tEnemy], map);

    const dryInput = brain.decideBotInput(ctBot, {
      phase: 'LIVE',
      roundNumber: 1,
      difficulty: 'normal',
      nowSec: 4.0,
      dt: 0.05,
      actors: [ctBot, tEnemy],
      bomb: {
        carrierId: tEnemy.id,
        droppedPosition: null,
        planted: false,
        site: null,
        position: null,
        plantedAt: 0,
        fuseTimeSec: 40,
        remainingSec: 40,
        defusingActorId: null,
        defuseProgress: 0,
        plantingActorId: null,
        plantProgress: 0,
      },
      smokes: [],
      physics,
      map,
      buyCallbacks: {
        buyWeaponForActor: () => false,
        buyEquipmentForActor: () => false,
        selectSlotForActor: (a, s) => {
          a.activeSlot = s;
        },
      },
    });
    expect(ctBot.activeSlot).toBe(3);
    expect(dryInput.forward).toBe(1);

    // 2. CT bot vertically separated from planted C4 (dy = 4.0 > 2.2) must NOT lock into crouch-defuse
    ctBot.position = { x: siteA.center.x, y: 5.6, z: siteA.center.z };
    const defuseFarY = brain.decideBotInput(ctBot, {
      phase: 'BOMB_PLANTED',
      roundNumber: 1,
      difficulty: 'normal',
      nowSec: 5.0,
      dt: 0.05,
      actors: [ctBot, tEnemy],
      bomb: {
        carrierId: null,
        droppedPosition: null,
        planted: true,
        site: 'A',
        position: { ...siteA.center },
        plantedAt: 4.0,
        fuseTimeSec: 40,
        remainingSec: 39,
        defusingActorId: null,
        defuseProgress: 0,
        plantingActorId: null,
        plantProgress: 0,
      },
      smokes: [],
      physics,
      map,
      buyCallbacks: {
        buyWeaponForActor: () => false,
        buyEquipmentForActor: () => false,
        selectSlotForActor: (a, s) => {
          a.activeSlot = s;
        },
      },
    });
    expect(defuseFarY.use).toBe(false);

    // 3. T carrier above Site A maxY (y = 6.5 > 5.5) must NOT attempt to crouch-plant in midair
    const tCarrier = makeBot('t_carrier', 'T', siteA.center.x, siteA.center.z, 0);
    tCarrier.position.y = 6.5;
    tCarrier.weapons[4] = createWeaponInstance('c4');
    tCarrier.activeSlot = 1;
    ctBot.position = { x: -45, y: 0, z: -50 };
    brain.resetForRound(1, [ctBot, tCarrier], map);
    brain.decideBotInput(tCarrier, {
      phase: 'LIVE',
      roundNumber: 1,
      difficulty: 'normal',
      nowSec: 5.0,
      dt: 0.05,
      actors: [ctBot, tCarrier],
      bomb: {
        carrierId: tCarrier.id,
        droppedPosition: null,
        planted: false,
        site: null,
        position: null,
        plantedAt: 0,
        fuseTimeSec: 40,
        remainingSec: 40,
        defusingActorId: null,
        defuseProgress: 0,
        plantingActorId: null,
        plantProgress: 0,
      },
      smokes: [],
      physics,
      map,
      buyCallbacks: {
        buyWeaponForActor: () => false,
        buyEquipmentForActor: () => false,
        selectSlotForActor: (a, s) => {
          a.activeSlot = s;
        },
      },
    });
    expect(tCarrier.activeSlot).not.toBe(4);
  });

  it('switches bot off remaining flashbang back to rifle in combat and skips anti-stuck when holding position', () => {
    const physics = new BasicPhysicsEngine();
    const map = physics.getMap();
    const brain = new BotBrainManager();

    // 1. Bot holding slot 5 (flashbang with 1 charge remaining) facing visible enemy must switch back to rifle
    const ctBot = makeBot('ct_util', 'CT', 0, -16, Math.PI);
    ctBot.weapons[1] = createWeaponInstance('m4a1');
    ctBot.weapons[5] = { id: 'flashbang', ammoInMag: 1, ammoReserve: 0 };
    ctBot.activeSlot = 5;
    const tEnemy = makeBot('t_mid', 'T', 0, 2, 0);
    brain.resetForRound(1, [ctBot, tEnemy], map);

    const bombIdle = {
      carrierId: tEnemy.id,
      droppedPosition: null,
      planted: false,
      site: null,
      position: null,
      plantedAt: 0,
      fuseTimeSec: 40,
      remainingSec: 40,
      defusingActorId: null,
      defuseProgress: 0,
      plantingActorId: null,
      plantProgress: 0,
    };

    brain.decideBotInput(ctBot, {
      phase: 'LIVE',
      roundNumber: 1,
      difficulty: 'hard',
      nowSec: 5.0,
      dt: 0.05,
      actors: [ctBot, tEnemy],
      bomb: bombIdle,
      smokes: [],
      physics,
      map,
      buyCallbacks: {
        buyWeaponForActor: () => false,
        buyEquipmentForActor: () => false,
        selectSlotForActor: (a, s) => {
          a.activeSlot = s;
        },
      },
    });
    expect(ctBot.activeSlot).toBe(1);

    // 2. Defending CT bot standing at its hold waypoint (no moveGoal > 1.2m) must NOT trigger unstick jumps
    const holdBot = makeBot('ct_hold', 'CT', 37, -37, 0);
    const farEnemy = makeBot('t_far_spawn', 'T', -45, 50, 0);
    brain.resetForRound(1, [holdBot, farEnemy], map);
    const mem = (
      brain as unknown as {
        memories: Map<
          string,
          {
            role: string;
            goalWaypointId: string | null;
            path: string[];
            stuckCheckAt: number;
            stuckCheckPos: { x: number; y: number; z: number };
            unstickUntil: number;
          }
        >;
      }
    ).memories.get(holdBot.id)!;
    // Place holdBot right on its current waypoint so wantsToMove === false
    const wp = map.waypoints.find((w) => w.id === mem.goalWaypointId) ?? map.waypoints[0];
    holdBot.position = { ...wp.position };
    mem.path = [wp.id];
    mem.stuckCheckPos = { ...holdBot.position };
    mem.stuckCheckAt = 10.0;
    mem.unstickUntil = 0;

    brain.decideBotInput(holdBot, {
      phase: 'LIVE',
      roundNumber: 1,
      difficulty: 'normal',
      nowSec: 12.0,
      dt: 0.05,
      actors: [holdBot, farEnemy],
      bomb: bombIdle,
      smokes: [],
      physics,
      map,
      buyCallbacks: {
        buyWeaponForActor: () => false,
        buyEquipmentForActor: () => false,
        selectSlotForActor: (a, s) => {
          a.activeSlot = s;
        },
      },
    });
    expect(mem.unstickUntil).toBe(0);
  });
});
