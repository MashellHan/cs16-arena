import {
  ActorState,
  GrenadeProjectile,
  HitboxZone,
  MapDefinition,
  PhysicsEnginePort,
  PlayerInputState,
  RaycastHit,
  SmokeCloud,
  Vec3,
  WEAPON_SPECS,
} from '@cs16/shared';
import { DUST_ARENA_MAP } from './dustMap';

export { DUST_ARENA_MAP };

export interface ExtendedRaycastHit extends RaycastHit {
  penetrated?: boolean;
  penetrationScale?: number;
  wallEntryPoint?: Vec3;
  wallColliderId?: string;
}

const ACTOR_RADIUS = 0.36;
const STAND_HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.25;
const STAND_EYE_HEIGHT = 1.65;
const CROUCH_EYE_HEIGHT = 1.15;
const STEP_HEIGHT = 0.42;
const GRAVITY = 18.5;
const JUMP_IMPULSE = 6.45;
const FOOTSTEP_DISTANCE = 2.45;
const GRENADE_RADIUS = 0.12;
const GRENADE_GRAVITY = 16.5;

interface AabbRayResult {
  tEnter: number;
  tExit: number;
  normal: Vec3;
}

function intersectRayAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
): AabbRayResult | null {
  let tMin = -Infinity;
  let tMax = Infinity;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    let s = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      s = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = s;
      ny = 0;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    let s = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      s = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = s;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    let s = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      s = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = 0;
      nz = s;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMax < 0) return null;
  return {
    tEnter: Math.max(0, tMin),
    tExit: tMax,
    normal: { x: nx, y: ny, z: nz },
  };
}

function intersectRaySphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number
): number | null {
  const vx = ox - cx;
  const vy = oy - cy;
  const vz = oz - cz;
  const b = vx * dx + vy * dy + vz * dz;
  const c = vx * vx + vy * vy + vz * vz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t1 = -b - sqrtD;
  if (t1 >= 0) return t1;
  const t2 = -b + sqrtD;
  return t2 >= 0 ? t2 : null;
}

function segmentIntersectsSphere(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number
): boolean {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-8) {
    const dx = ax - cx;
    const dy = ay - cy;
    const dz = az - cz;
    return dx * dx + dy * dy + dz * dz <= radius * radius;
  }
  const t = Math.max(0, Math.min(1, ((cx - ax) * abx + (cy - ay) * aby + (cz - az) * abz) / lenSq));
  const px = ax + abx * t - cx;
  const py = ay + aby * t - cy;
  const pz = az + abz * t - cz;
  return px * px + py * py + pz * pz <= radius * radius;
}

export class BasicPhysicsEngine implements PhysicsEnginePort {
  private map: MapDefinition = DUST_ARENA_MAP;
  private footstepAccum = new Map<string, number>();
  private footstepReady = new Map<string, boolean>();

  getMap(): MapDefinition {
    return this.map;
  }

  getEyeHeight(actor: ActorState): number {
    return actor.crouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
  }

  consumeFootstep(actorId: string): boolean {
    if (this.footstepReady.get(actorId)) {
      this.footstepReady.set(actorId, false);
      return true;
    }
    return false;
  }

  private hasHeadroom(x: number, y: number, z: number, height: number): boolean {
    const r = ACTOR_RADIUS - 0.02;
    for (const c of this.map.colliders) {
      if (c.blocksMovement === false) continue;
      if (
        x + r > c.minX &&
        x - r < c.maxX &&
        z + r > c.minZ &&
        z - r < c.maxZ &&
        y + height > c.minY + 0.01 &&
        y < c.maxY - 0.01
      ) {
        return false;
      }
    }
    return true;
  }

  private getFloorBelow(x: number, y: number, z: number, maxReach: number): number {
    let floorY = 0;
    const r = ACTOR_RADIUS - 0.02;
    for (const c of this.map.colliders) {
      if (c.blocksMovement === false) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        if (c.maxY <= y + maxReach && c.maxY > floorY) {
          floorY = c.maxY;
        }
      }
    }
    return floorY;
  }

  stepActorMovement(actor: ActorState, input: PlayerInputState, rawDt: number): void {
    if (!actor.alive) return;
    const safeDt = Number.isFinite(rawDt) ? rawDt : 1 / 60;
    const dt = Math.min(0.05, Math.max(0.0005, safeDt));

    // Determine desired crouch state (prevent uncrouching if under low ceiling)
    let crouching = input.crouch;
    if (!crouching && actor.crouching) {
      if (!this.hasHeadroom(actor.position.x, actor.position.y, actor.position.z, STAND_HEIGHT)) {
        crouching = true;
      }
    }
    actor.crouching = crouching;
    const actorHeight = crouching ? CROUCH_HEIGHT : STAND_HEIGHT;

    // Normalize move input (guard against non-finite axes or look angles)
    let fwd = Number.isFinite(input.forward) ? input.forward : 0;
    let str = Number.isFinite(input.strafe) ? input.strafe : 0;
    const safeYaw = Number.isFinite(input.yaw) ? input.yaw : actor.yaw;
    const safePitch = Number.isFinite(input.pitch)
      ? Math.max(-1.48, Math.min(1.48, input.pitch))
      : actor.pitch;
    const mag = Math.hypot(fwd, str);
    if (mag > 1) {
      fwd /= mag;
      str /= mag;
    }

    const activeWeapon = actor.weapons[actor.activeSlot];
    const weaponMult = activeWeapon ? WEAPON_SPECS[activeWeapon.id].moveSpeedMultiplier : 1.0;
    const baseSpeed = crouching ? 2.9 : input.walk ? 3.8 : 6.6;
    const targetSpeed = baseSpeed * weaponMult;

    const sin = Math.sin(safeYaw);
    const cos = Math.cos(safeYaw);
    const wishVx = (-sin * fwd + cos * str) * targetSpeed;
    const wishVz = (-cos * fwd - sin * str) * targetSpeed;

    // Snappy CS 1.6 ground response, slight inertia in air
    if (actor.grounded) {
      const accel = Math.min(1, dt * 18);
      actor.velocity.x += (wishVx - actor.velocity.x) * accel;
      actor.velocity.z += (wishVz - actor.velocity.z) * accel;
      if (mag < 0.01 && Math.hypot(actor.velocity.x, actor.velocity.z) < 0.12) {
        actor.velocity.x = 0;
        actor.velocity.z = 0;
      }
    } else {
      const airControl = Math.min(1, dt * 4.5);
      actor.velocity.x += (wishVx - actor.velocity.x) * airControl;
      actor.velocity.z += (wishVz - actor.velocity.z) * airControl;
    }

    const prevX = actor.position.x;
    const prevZ = actor.position.z;
    // If actor was teleported/spawned at y=0 inside an elevated floor deck, lift onto the deck surface
    for (const c of this.map.colliders) {
      if (
        c.blocksMovement !== false &&
        c.material === 'sand' &&
        c.minY <= 0.05 &&
        prevX + ACTOR_RADIUS > c.minX &&
        prevX - ACTOR_RADIUS < c.maxX &&
        prevZ + ACTOR_RADIUS > c.minZ &&
        prevZ - ACTOR_RADIUS < c.maxZ &&
        actor.position.y < c.maxY - 0.01 &&
        this.hasHeadroom(prevX, c.maxY, prevZ, actorHeight)
      ) {
        actor.position.y = c.maxY;
        actor.grounded = true;
      }
    }

    let nextX = prevX + actor.velocity.x * dt;
    let nextZ = prevZ + actor.velocity.z * dt;
    let nextY = actor.position.y;
    const rawNextX = nextX;
    const rawNextZ = nextZ;

    // Resolve X axis with step-up
    nextX = this.resolveAxisX(prevX, nextX, nextY, prevZ, actorHeight, actor.grounded, (stepY) => {
      nextY = stepY;
    });

    // Resolve Z axis with step-up
    nextZ = this.resolveAxisZ(nextX, nextY, prevZ, nextZ, actorHeight, actor.grounded, (stepY) => {
      nextY = stepY;
    });

    // World bounds safety clamp
    const { bounds } = this.map;
    nextX = Math.max(bounds.minX + 2 + ACTOR_RADIUS, Math.min(bounds.maxX - 2 - ACTOR_RADIUS, nextX));
    nextZ = Math.max(bounds.minZ + 2 + ACTOR_RADIUS, Math.min(bounds.maxZ - 2 - ACTOR_RADIUS, nextZ));

    // Zero blocked horizontal velocity components so wall-blocked actors don't trigger phantom run footsteps/spread
    if (Math.abs(nextX - rawNextX) > 1e-4) {
      actor.velocity.x = 0;
    }
    if (Math.abs(nextZ - rawNextZ) > 1e-4) {
      actor.velocity.z = 0;
    }

    // Jump & gravity
    if (input.jump && actor.grounded) {
      actor.velocity.y = JUMP_IMPULSE;
      actor.grounded = false;
    }

    actor.velocity.y -= GRAVITY * dt;
    const proposedY = nextY + actor.velocity.y * dt;

    // Ceiling check when rising
    if (actor.velocity.y > 0) {
      let ceilingY = Infinity;
      const r = ACTOR_RADIUS - 0.02;
      for (const c of this.map.colliders) {
        if (c.blocksMovement === false) continue;
        if (nextX + r > c.minX && nextX - r < c.maxX && nextZ + r > c.minZ && nextZ - r < c.maxZ) {
          if (c.minY >= nextY + actorHeight - 0.08 && c.minY < ceilingY) {
            ceilingY = c.minY;
          }
        }
      }
      if (proposedY + actorHeight > ceilingY) {
        nextY = Math.max(0, ceilingY - actorHeight);
        actor.velocity.y = 0;
      } else {
        nextY = proposedY;
      }
      actor.grounded = false;
    } else {
      const floorY = this.getFloorBelow(nextX, nextY, nextZ, STEP_HEIGHT * 0.5);
      if (proposedY <= floorY + 0.002) {
        nextY = floorY;
        actor.velocity.y = 0;
        actor.grounded = true;
      } else {
        nextY = proposedY;
        actor.grounded = false;
      }
    }

    actor.position.x = nextX;
    actor.position.y = nextY;
    actor.position.z = nextZ;
    actor.yaw = safeYaw;
    actor.pitch = safePitch;

    // Footstep accumulation (silent when Shift walking or Ctrl crouching)
    const movedHoriz = Math.hypot(nextX - prevX, nextZ - prevZ);
    if (actor.grounded && !input.walk && !crouching && movedHoriz > 0.005) {
      const acc = (this.footstepAccum.get(actor.id) ?? 0) + movedHoriz;
      if (acc >= FOOTSTEP_DISTANCE) {
        this.footstepAccum.set(actor.id, acc - FOOTSTEP_DISTANCE);
        this.footstepReady.set(actor.id, true);
      } else {
        this.footstepAccum.set(actor.id, acc);
      }
    } else if (!actor.grounded || input.walk || crouching) {
      this.footstepAccum.set(actor.id, 0);
    }
  }

  private resolveAxisX(
    prevX: number,
    targetX: number,
    y: number,
    z: number,
    height: number,
    grounded: boolean,
    onStep: (newY: number) => void
  ): number {
    let x = targetX;
    const r = ACTOR_RADIUS;
    for (const c of this.map.colliders) {
      if (c.blocksMovement === false) continue;
      if (z + r <= c.minZ || z - r >= c.maxZ) continue;
      if (y + height <= c.minY + 0.01 || y >= c.maxY - 0.01) continue;
      if (x + r <= c.minX || x - r >= c.maxX) continue;

      // Attempt smooth step-up
      if (grounded && c.maxY <= y + STEP_HEIGHT && this.hasHeadroom(x, c.maxY, z, height)) {
        onStep(c.maxY);
        y = c.maxY;
        continue;
      }

      if (prevX <= (c.minX + c.maxX) * 0.5) {
        x = Math.min(x, c.minX - r - 0.001);
      } else {
        x = Math.max(x, c.maxX + r + 0.001);
      }
    }
    return x;
  }

  private resolveAxisZ(
    x: number,
    y: number,
    prevZ: number,
    targetZ: number,
    height: number,
    grounded: boolean,
    onStep: (newY: number) => void
  ): number {
    let z = targetZ;
    const r = ACTOR_RADIUS;
    for (const c of this.map.colliders) {
      if (c.blocksMovement === false) continue;
      if (x + r <= c.minX || x - r >= c.maxX) continue;
      if (y + height <= c.minY + 0.01 || y >= c.maxY - 0.01) continue;
      if (z + r <= c.minZ || z - r >= c.maxZ) continue;

      // Attempt smooth step-up
      if (grounded && c.maxY <= y + STEP_HEIGHT && this.hasHeadroom(x, c.maxY, z, height)) {
        onStep(c.maxY);
        y = c.maxY;
        continue;
      }

      if (prevZ <= (c.minZ + c.maxZ) * 0.5) {
        z = Math.min(z, c.minZ - r - 0.001);
      } else {
        z = Math.max(z, c.maxZ + r + 0.001);
      }
    }
    return z;
  }

  raycastWorldAndActors(
    origin: Vec3,
    direction: Vec3,
    maxDist: number,
    ignoreActorId: string,
    actors: ActorState[]
  ): ExtendedRaycastHit {
    const safeMaxDist = Number.isFinite(maxDist) ? Math.max(0, maxDist) : 0;
    const validOrigin =
      Number.isFinite(origin.x) && Number.isFinite(origin.y) && Number.isFinite(origin.z);
    const validDir =
      Number.isFinite(direction.x) &&
      Number.isFinite(direction.y) &&
      Number.isFinite(direction.z);
    const dirLen = validDir ? Math.hypot(direction.x, direction.y, direction.z) : 0;
    if (!validOrigin || !validDir || dirLen < 1e-8 || safeMaxDist <= 0) {
      return {
        hit: false,
        distance: safeMaxDist,
        point: validOrigin ? { ...origin } : { x: 0, y: 0, z: 0 },
        normal: { x: 0, y: 1, z: 0 },
      };
    }
    const dx = direction.x / dirLen;
    const dy = direction.y / dirLen;
    const dz = direction.z / dirLen;

    // 1. Collect world AABB hits along ray
    interface WorldRayHit {
      tEnter: number;
      tExit: number;
      normal: Vec3;
      colliderId: string;
      penetrable: boolean;
    }

    const worldHits: WorldRayHit[] = [];
    for (const c of this.map.colliders) {
      if (c.blocksBullets === false) continue;
      const res = intersectRayAABB(
        origin.x,
        origin.y,
        origin.z,
        dx,
        dy,
        dz,
        c.minX,
        c.minY,
        c.minZ,
        c.maxX,
        c.maxY,
        c.maxZ
      );
      if (res && res.tEnter <= safeMaxDist && res.tExit > 0.02) {
        worldHits.push({
          tEnter: res.tEnter,
          tExit: res.tExit,
          normal: res.normal,
          colliderId: c.id,
          penetrable: Boolean(c.penetrable),
        });
      }
    }

    // Ground plane y=0 check if looking downward
    if (dy < -1e-6 && origin.y > 0) {
      const tGround = -origin.y / dy;
      if (tGround >= 0 && tGround <= safeMaxDist) {
        worldHits.push({
          tEnter: tGround,
          tExit: tGround + 10,
          normal: { x: 0, y: 1, z: 0 },
          colliderId: 'ground',
          penetrable: false,
        });
      }
    }

    worldHits.sort((a, b) => a.tEnter - b.tEnter);

    // Compute solid stopping distance & penetrable wall attenuation
    let solidLimitDist = safeMaxDist;
    let firstWallHit: WorldRayHit | null = null;
    const penZones: Array<{ tExit: number; scale: number; entryPoint: Vec3; colliderId: string }> = [];
    let currentScale = 1.0;

    for (const wh of worldHits) {
      if (wh.tEnter >= solidLimitDist) break;
      if (!firstWallHit) firstWallHit = wh;

      if (!wh.penetrable) {
        solidLimitDist = wh.tEnter;
        break;
      }

      const thickness = wh.tExit - wh.tEnter;
      if (thickness > 2.6 || penZones.length >= 2) {
        solidLimitDist = wh.tEnter;
        break;
      }

      currentScale *= thickness > 1.2 ? 0.5 : 0.68;
      penZones.push({
        tExit: wh.tExit,
        scale: currentScale,
        entryPoint: {
          x: origin.x + dx * wh.tEnter,
          y: origin.y + dy * wh.tEnter,
          z: origin.z + dz * wh.tEnter,
        },
        colliderId: wh.colliderId,
      });
    }

    // 2. Test all alive actors up to solidLimitDist
    let bestActorHit: {
      dist: number;
      actorId: string;
      hitbox: HitboxZone;
      normal: Vec3;
    } | null = null;

    for (const actor of actors) {
      if (!actor.alive || actor.id === ignoreActorId) continue;

      const hit = this.raycastSingleActor(origin.x, origin.y, origin.z, dx, dy, dz, actor, solidLimitDist);
      if (hit && (!bestActorHit || hit.dist < bestActorHit.dist)) {
        bestActorHit = {
          dist: hit.dist,
          actorId: actor.id,
          hitbox: hit.hitbox,
          normal: hit.normal,
        };
      }
    }

    if (bestActorHit) {
      // Determine whether this actor was hit through a penetrable wall
      let penScale = 1.0;
      let penetrated = false;
      let wallEntryPoint: Vec3 | undefined;
      let wallColliderId: string | undefined;

      for (const pz of penZones) {
        if (bestActorHit.dist > pz.tExit - 0.05) {
          penetrated = true;
          penScale = pz.scale;
          if (!wallEntryPoint) {
            wallEntryPoint = pz.entryPoint;
            wallColliderId = pz.colliderId;
          }
        }
      }

      return {
        hit: true,
        distance: bestActorHit.dist,
        point: {
          x: origin.x + dx * bestActorHit.dist,
          y: origin.y + dy * bestActorHit.dist,
          z: origin.z + dz * bestActorHit.dist,
        },
        normal: bestActorHit.normal,
        actorId: bestActorHit.actorId,
        hitbox: bestActorHit.hitbox,
        penetrated,
        penetrationScale: penScale,
        wallEntryPoint,
        wallColliderId,
      };
    }

    if (firstWallHit) {
      return {
        hit: true,
        distance: firstWallHit.tEnter,
        point: {
          x: origin.x + dx * firstWallHit.tEnter,
          y: origin.y + dy * firstWallHit.tEnter,
          z: origin.z + dz * firstWallHit.tEnter,
        },
        normal: firstWallHit.normal,
        colliderId: firstWallHit.colliderId,
        penetrated: false,
        penetrationScale: 1.0,
      };
    }

    return {
      hit: false,
      distance: safeMaxDist,
      point: {
        x: origin.x + dx * safeMaxDist,
        y: origin.y + dy * safeMaxDist,
        z: origin.z + dz * safeMaxDist,
      },
      normal: { x: 0, y: 1, z: 0 },
    };
  }

  private raycastSingleActor(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    actor: ActorState,
    maxDist: number
  ): { dist: number; hitbox: HitboxZone; normal: Vec3 } | null {
    // Transform ray into actor's yaw-aligned local space (origin at actor feet)
    const relOx = ox - actor.position.x;
    const relOy = oy - actor.position.y;
    const relOz = oz - actor.position.z;

    const c = Math.cos(actor.yaw);
    const s = Math.sin(actor.yaw);
    // Rotate by -yaw around Y
    const lox = relOx * c - relOz * s;
    const loy = relOy;
    const loz = relOx * s + relOz * c;

    const ldx = dx * c - dz * s;
    const ldy = dy;
    const ldz = dx * s + dz * c;

    const crouch = actor.crouching;
    const headCy = crouch ? 1.12 : 1.62;
    const headRadius = 0.175;

    let bestDist = maxDist;
    let bestZone: HitboxZone | null = null;
    let bestLocalNormal: Vec3 = { x: 0, y: 0, z: 1 };

    // 1. Head sphere
    const tHead = intersectRaySphere(lox, loy, loz, ldx, ldy, ldz, 0, headCy, 0, headRadius);
    if (tHead !== null && tHead < bestDist) {
      bestDist = tHead;
      bestZone = 'head';
      const hx = lox + ldx * tHead;
      const hy = loy + ldy * tHead - headCy;
      const hz = loz + ldz * tHead;
      const len = Math.hypot(hx, hy, hz) || 1;
      bestLocalNormal = { x: hx / len, y: hy / len, z: hz / len };
    }

    // 2. Torso & Limb OBBs in local actor space
    const boxes: Array<{
      zone: HitboxZone;
      minX: number;
      minY: number;
      minZ: number;
      maxX: number;
      maxY: number;
      maxZ: number;
    }> = crouch
      ? [
          { zone: 'chest', minX: -0.25, minY: 0.62, minZ: -0.19, maxX: 0.25, maxY: 0.96, maxZ: 0.19 },
          { zone: 'stomach', minX: -0.23, minY: 0.38, minZ: -0.18, maxX: 0.23, maxY: 0.62, maxZ: 0.18 },
          { zone: 'limb', minX: -0.23, minY: 0.0, minZ: -0.18, maxX: 0.23, maxY: 0.38, maxZ: 0.18 },
          { zone: 'limb', minX: -0.36, minY: 0.56, minZ: -0.13, maxX: -0.25, maxY: 0.94, maxZ: 0.13 },
          { zone: 'limb', minX: 0.25, minY: 0.56, minZ: -0.13, maxX: 0.36, maxY: 0.94, maxZ: 0.13 },
        ]
      : [
          { zone: 'chest', minX: -0.24, minY: 1.0, minZ: -0.18, maxX: 0.24, maxY: 1.44, maxZ: 0.18 },
          { zone: 'stomach', minX: -0.22, minY: 0.68, minZ: -0.17, maxX: 0.22, maxY: 1.0, maxZ: 0.17 },
          { zone: 'limb', minX: -0.21, minY: 0.0, minZ: -0.16, maxX: 0.21, maxY: 0.68, maxZ: 0.16 },
          { zone: 'limb', minX: -0.35, minY: 0.92, minZ: -0.12, maxX: -0.24, maxY: 1.4, maxZ: 0.12 },
          { zone: 'limb', minX: 0.24, minY: 0.92, minZ: -0.12, maxX: 0.35, maxY: 1.4, maxZ: 0.12 },
        ];

    for (const b of boxes) {
      const hit = intersectRayAABB(
        lox,
        loy,
        loz,
        ldx,
        ldy,
        ldz,
        b.minX,
        b.minY,
        b.minZ,
        b.maxX,
        b.maxY,
        b.maxZ
      );
      if (hit && hit.tEnter < bestDist - (bestZone === 'head' ? 0.04 : 0)) {
        bestDist = hit.tEnter;
        bestZone = b.zone;
        bestLocalNormal = hit.normal;
      }
    }

    if (!bestZone) return null;

    // Rotate local normal back to world space (+yaw)
    const worldNormal: Vec3 = {
      x: bestLocalNormal.x * c + bestLocalNormal.z * s,
      y: bestLocalNormal.y,
      z: -bestLocalNormal.x * s + bestLocalNormal.z * c,
    };

    return { dist: bestDist, hitbox: bestZone, normal: worldNormal };
  }

  hasLineOfSight(from: Vec3, to: Vec3, smokes?: SmokeCloud[]): boolean {
    if (
      !Number.isFinite(from.x) ||
      !Number.isFinite(from.y) ||
      !Number.isFinite(from.z) ||
      !Number.isFinite(to.x) ||
      !Number.isFinite(to.y) ||
      !Number.isFinite(to.z)
    ) {
      return false;
    }
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (!Number.isFinite(dist)) return false;
    if (dist < 1e-4) return true;
    if (dist > 135) return false;

    const inv = 1 / dist;
    const nx = dx * inv;
    const ny = dy * inv;
    const nz = dz * inv;

    for (const c of this.map.colliders) {
      if (c.blocksBullets === false) continue;
      const hit = intersectRayAABB(
        from.x,
        from.y,
        from.z,
        nx,
        ny,
        nz,
        c.minX,
        c.minY,
        c.minZ,
        c.maxX,
        c.maxY,
        c.maxZ
      );
      if (hit && hit.tEnter < dist - 0.05 && hit.tExit > 0.05) {
        return false;
      }
    }

    if (smokes && smokes.length > 0) {
      for (const s of smokes) {
        const effRadius = s.radius * 0.92;
        if (
          segmentIntersectsSphere(
            from.x,
            from.y,
            from.z,
            to.x,
            to.y,
            to.z,
            s.position.x,
            s.position.y + 1.25,
            s.position.z,
            effRadius
          )
        ) {
          return false;
        }
      }
    }

    return true;
  }

  stepGrenades(
    grenades: GrenadeProjectile[],
    rawDt: number,
    nowSec: number
  ): Array<{ grenade: GrenadeProjectile; event: 'detonate' }> {
    const safeDt = Number.isFinite(rawDt) ? rawDt : 1 / 60;
    const dt = Math.min(0.05, Math.max(0.0005, safeDt));
    const events: Array<{ grenade: GrenadeProjectile; event: 'detonate' }> = [];

    for (const g of grenades) {
      if (g.detonated) continue;

      g.velocity.y -= GRENADE_GRAVITY * dt;

      // Sub-step horizontal & vertical collision against world AABBs
      const subSteps = 2;
      const subDt = dt / subSteps;

      for (let s = 0; s < subSteps; s++) {
        // X
        const { bounds } = this.map;
        const minX = bounds.minX + 2 + GRENADE_RADIUS;
        const maxX = bounds.maxX - 2 - GRENADE_RADIUS;
        const minZ = bounds.minZ + 2 + GRENADE_RADIUS;
        const maxZ = bounds.maxZ - 2 - GRENADE_RADIUS;

        const nextX = g.position.x + g.velocity.x * subDt;
        if (nextX < minX || nextX > maxX || this.checkGrenadeOverlap(nextX, g.position.y, g.position.z)) {
          g.position.x = Math.max(minX, Math.min(maxX, g.position.x));
          g.velocity.x = -g.velocity.x * 0.56;
          g.velocity.z *= 0.85;
        } else {
          g.position.x = nextX;
        }

        // Z
        const nextZ = g.position.z + g.velocity.z * subDt;
        if (nextZ < minZ || nextZ > maxZ || this.checkGrenadeOverlap(g.position.x, g.position.y, nextZ)) {
          g.position.z = Math.max(minZ, Math.min(maxZ, g.position.z));
          g.velocity.z = -g.velocity.z * 0.56;
          g.velocity.x *= 0.85;
        } else {
          g.position.z = nextZ;
        }

        // Y
        const nextY = g.position.y + g.velocity.y * subDt;
        if (nextY <= GRENADE_RADIUS) {
          g.position.y = GRENADE_RADIUS;
          if (Math.abs(g.velocity.y) < 0.8) {
            g.velocity.y = 0;
            g.velocity.x *= Math.pow(0.18, subDt * 3);
            g.velocity.z *= Math.pow(0.18, subDt * 3);
          } else {
            g.velocity.y = Math.abs(g.velocity.y) * 0.46;
            g.velocity.x *= 0.72;
            g.velocity.z *= 0.72;
          }
        } else if (this.checkGrenadeOverlap(g.position.x, nextY, g.position.z)) {
          if (g.velocity.y < 0) {
            // Bounce off top of crate/deck
            if (Math.abs(g.velocity.y) < 0.8) {
              g.velocity.y = 0;
              g.velocity.x *= Math.pow(0.18, subDt * 3);
              g.velocity.z *= Math.pow(0.18, subDt * 3);
            } else {
              g.velocity.y = Math.abs(g.velocity.y) * 0.46;
              g.velocity.x *= 0.72;
              g.velocity.z *= 0.72;
            }
          } else {
            g.velocity.y = -Math.abs(g.velocity.y) * 0.46;
          }
        } else {
          g.position.y = nextY;
        }
      }

      if (nowSec >= g.detonateAt) {
        g.detonated = true;
        events.push({ grenade: g, event: 'detonate' });
      }
    }

    return events;
  }

  private checkGrenadeOverlap(x: number, y: number, z: number): boolean {
    const r = GRENADE_RADIUS;
    for (const c of this.map.colliders) {
      if (c.blocksMovement === false) continue;
      if (
        x + r > c.minX &&
        x - r < c.maxX &&
        y + r > c.minY &&
        y - r < c.maxY &&
        z + r > c.minZ &&
        z - r < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }
}
