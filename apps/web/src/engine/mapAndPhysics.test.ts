import { describe, expect, it } from 'vitest';
import { ActorState, GrenadeProjectile, PlayerInputState } from '@cs16/shared';
import { BasicPhysicsEngine, DUST_ARENA_MAP } from './mapAndPhysics';

function makeActor(id: string, team: 'CT' | 'T', x: number, y: number, z: number, yaw = 0): ActorState {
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
    position: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
    yaw,
    pitch: 0,
    crouching: false,
    grounded: true,
    activeSlot: 1,
    previousSlot: 2,
    weapons: {
      1: { id: 'ak47', ammoInMag: 30, ammoReserve: 90 },
      3: { id: 'knife', ammoInMag: 0, ammoReserve: 0 },
    },
    reloadingUntil: 0,
    nextFireAt: 0,
    scopeLevel: 0,
    flashBlindUntil: 0,
    recoilShots: 0,
    lastShotAt: 0,
  };
}

const IDLE: PlayerInputState = {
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

describe('DUST_ARENA_MAP & BasicPhysicsEngine', () => {
  it('connects all waypoint neighbors with walkable paths (no solid wall blocking)', () => {
    const physics = new BasicPhysicsEngine();
    const wpMap = new Map(DUST_ARENA_MAP.waypoints.map((w) => [w.id, w]));

    for (const wp of DUST_ARENA_MAP.waypoints) {
      for (const nId of wp.neighbors) {
        const neighbor = wpMap.get(nId);
        expect(neighbor).toBeDefined();
        if (!neighbor) continue;

        const dx = neighbor.position.x - wp.position.x;
        const dz = neighbor.position.z - wp.position.z;
        const yaw = Math.atan2(-dx, -dz);
        const actor = makeActor('nav_tester', 'T', wp.position.x, wp.position.y, wp.position.z, yaw);
        const dist = Math.hypot(dx, dz);
        const steps = Math.ceil((dist / 6.0) * 30) + 25;

        for (let i = 0; i < steps; i++) {
          const curDx = neighbor.position.x - actor.position.x;
          const curDz = neighbor.position.z - actor.position.z;
          const curYaw = Math.atan2(-curDx, -curDz);
          if (Math.hypot(curDx, curDz) < 0.7) break;
          physics.stepActorMovement(actor, { ...IDLE, forward: 1, yaw: curYaw }, 1 / 30);
        }

        const remDist = Math.hypot(
          neighbor.position.x - actor.position.x,
          neighbor.position.z - actor.position.z
        );
        expect(remDist, `Path ${wp.id} -> ${nId} blocked at (${actor.position.x.toFixed(2)}, ${actor.position.z.toFixed(2)})`).toBeLessThan(1.1);
      }
    }
  });

  it('penetrates mid wooden doors with attenuation while blocking solid metal frames', () => {
    const physics = new BasicPhysicsEngine();
    const ct = makeActor('ct', 'CT', -3.5, 0, -5, Math.PI);

    // Shoot through mid_door_l (x: -6..-1.05, z: -1.6..-0.4, penetrable: true) from z = 4 toward -Z
    const penHit = physics.raycastWorldAndActors(
      { x: -3.5, y: 1.62, z: 4 },
      { x: 0, y: 0, z: -1 },
      30,
      'shooter',
      [ct]
    );
    expect(penHit.hit).toBe(true);
    expect(penHit.actorId).toBe('ct');
    expect(penHit.hitbox).toBe('head');
    expect(penHit.penetrated).toBe(true);
    expect(penHit.penetrationScale).toBeLessThan(1);

    // Shoot into mid_frame_l (x: -10..-6, penetrable: false) with actor behind it
    const ctBehindFrame = makeActor('ct2', 'CT', -8, 0, -5, Math.PI);
    const solidHit = physics.raycastWorldAndActors(
      { x: -8, y: 1.5, z: 4 },
      { x: 0, y: 0, z: -1 },
      30,
      'shooter',
      [ctBehindFrame]
    );
    expect(solidHit.hit).toBe(true);
    expect(solidHit.actorId).toBeUndefined();
    expect(solidHit.colliderId).toBe('mid_frame_l');
  });

  it('lowers head hitbox when crouching and triggers silent footsteps only when running', () => {
    const physics = new BasicPhysicsEngine();
    const target = makeActor('croucher', 'CT', 0, 0, -4, Math.PI);
    target.crouching = true;

    // Shot at standing head height 1.62 misses crouching actor!
    const missHigh = physics.raycastWorldAndActors(
      { x: 0, y: 1.62, z: 4 },
      { x: 0, y: 0, z: -1 },
      20,
      'shooter',
      [target]
    );
    expect(missHigh.actorId).toBeUndefined();

    // Shot at crouch head height 1.12 hits head!
    const hitCrouchHead = physics.raycastWorldAndActors(
      { x: 0, y: 1.12, z: 4 },
      { x: 0, y: 0, z: -1 },
      20,
      'shooter',
      [target]
    );
    expect(hitCrouchHead.actorId).toBe('croucher');
    expect(hitCrouchHead.hitbox).toBe('head');

    // Footstep check: silent on Shift walk, audible on normal run
    const walker = makeActor('walker', 'T', 0, 0, 20, 0);
    for (let i = 0; i < 30; i++) {
      physics.stepActorMovement(walker, { ...IDLE, forward: 1, walk: true }, 0.05);
    }
    expect(physics.consumeFootstep('walker')).toBe(false);

    for (let i = 0; i < 15; i++) {
      physics.stepActorMovement(walker, { ...IDLE, forward: 1, walk: false }, 0.05);
    }
    expect(physics.consumeFootstep('walker')).toBe(true);
  });

  it('bounces grenades off solid walls and blocks LOS across smoke clouds and walls', () => {
    const physics = new BasicPhysicsEngine();
    const g: GrenadeProjectile = {
      id: 'g1',
      kind: 'hegrenade',
      ownerId: 'p1',
      ownerTeam: 'T',
      position: { x: -8, y: 1.5, z: 1.5 },
      velocity: { x: 0, y: 0, z: -12 },
      detonateAt: 5,
      detonated: false,
    };

    for (let i = 0; i < 12; i++) {
      physics.stepGrenades([g], 0.03, i * 0.03);
    }
    // Should have bounced off mid_frame_l (z: -2..0) back into +Z
    expect(g.position.z).toBeGreaterThan(0);
    expect(g.velocity.z).toBeGreaterThan(0);

    expect(
      physics.hasLineOfSight({ x: -8, y: 1.5, z: 4 }, { x: -8, y: 1.5, z: -4 })
    ).toBe(false);
    expect(
      physics.hasLineOfSight(
        { x: 0, y: 1.5, z: 4 },
        { x: 0, y: 1.5, z: -4 },
        [{ id: 'sm', position: { x: 0, y: 0, z: 0 }, radius: 4, expiresAt: 20 }]
      )
    ).toBe(false);
  });

  it('guards stepActorMovement and stepGrenades against NaN/Infinity dt without poisoning positions', () => {
    const physics = new BasicPhysicsEngine();
    const actor = makeActor('safe_actor', 'CT', 0, 0, -20, Math.PI);
    physics.stepActorMovement(actor, { ...IDLE, forward: 1, yaw: Math.PI }, Number.NaN);
    physics.stepActorMovement(actor, { ...IDLE, forward: 1, yaw: Math.PI }, Number.POSITIVE_INFINITY);
    expect(Number.isFinite(actor.position.x)).toBe(true);
    expect(Number.isFinite(actor.position.y)).toBe(true);
    expect(Number.isFinite(actor.position.z)).toBe(true);
    expect(Number.isFinite(actor.velocity.x)).toBe(true);

    const g: GrenadeProjectile = {
      id: 'g_nan',
      kind: 'hegrenade',
      ownerId: 'p1',
      ownerTeam: 'T',
      position: { x: 0, y: 1.5, z: 10 },
      velocity: { x: 2, y: 1, z: -5 },
      detonateAt: 5,
      detonated: false,
    };
    physics.stepGrenades([g], Number.NaN, 0.1);
    physics.stepGrenades([g], Number.POSITIVE_INFINITY, 0.2);
    expect(Number.isFinite(g.position.x)).toBe(true);
    expect(Number.isFinite(g.position.y)).toBe(true);
    expect(Number.isFinite(g.position.z)).toBe(true);
  });

  it('guards non-finite movement/raycast/LOS inputs and zeroes velocity blocked by solid walls', () => {
    const physics = new BasicPhysicsEngine();

    // 1. Non-finite forward/strafe/yaw/pitch must not poison actor position, velocity, or look angles
    const actor = makeActor('finite_guard', 'CT', 0, 0, -20, Math.PI);
    physics.stepActorMovement(
      actor,
      {
        ...IDLE,
        forward: Number.NaN,
        strafe: Number.POSITIVE_INFINITY,
        yaw: Number.NaN,
        pitch: Number.POSITIVE_INFINITY,
      },
      0.03
    );
    expect(Number.isFinite(actor.position.x)).toBe(true);
    expect(Number.isFinite(actor.position.z)).toBe(true);
    expect(Number.isFinite(actor.velocity.x)).toBe(true);
    expect(Number.isFinite(actor.velocity.z)).toBe(true);
    expect(actor.yaw).toBe(Math.PI);
    expect(actor.pitch).toBe(0);

    // 2. Pushing flush against north perimeter wall (z = -62) zeroes blocked Z velocity instead of keeping run speed
    const wallPusher = makeActor('wall_pusher', 'CT', 0, 0, -61.5, 0);
    for (let i = 0; i < 25; i++) {
      physics.stepActorMovement(wallPusher, { ...IDLE, forward: 1, yaw: 0 }, 0.04);
    }
    expect(wallPusher.position.z).toBeGreaterThan(-62);
    expect(wallPusher.velocity.z).toBe(0);

    // 3. Non-finite raycast/LOS inputs return safe non-hitting/false results instead of NaN
    const badRay = physics.raycastWorldAndActors(
      { x: 0, y: 1.5, z: 0 },
      { x: Number.NaN, y: 0, z: -1 },
      50,
      'shooter',
      [actor]
    );
    expect(badRay.hit).toBe(false);
    expect(Number.isFinite(badRay.point.x)).toBe(true);

    const badDist = physics.raycastWorldAndActors(
      { x: 0, y: 1.5, z: 0 },
      { x: 0, y: 0, z: -1 },
      Number.NaN,
      'shooter',
      [actor]
    );
    expect(badDist.hit).toBe(false);
    expect(badDist.distance).toBe(0);

    expect(physics.hasLineOfSight({ x: Number.NaN, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: -5 })).toBe(false);
    expect(physics.hasLineOfSight({ x: 0, y: 1.5, z: 0 }, { x: 0, y: Number.POSITIVE_INFINITY, z: -5 })).toBe(
      false
    );
  });
});
