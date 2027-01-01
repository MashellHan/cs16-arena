import {
  ActorState,
  HitboxZone,
  Vec3,
  WEAPON_SPECS,
  WeaponId,
  WeaponInstance,
  WeaponSpec,
} from '@cs16/shared';

export function createWeaponInstance(id: WeaponId): WeaponInstance {
  const spec = WEAPON_SPECS[id];
  return {
    id,
    ammoInMag: spec.magazineSize,
    ammoReserve: spec.reserveMax,
    silenced: spec.hasSilencerToggle ? true : undefined,
    burstMode: spec.hasBurstToggle ? false : undefined,
  };
}

export function getLookDirection(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cp,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cp,
  };
}

export function computeActorSpread(actor: ActorState, weapon: WeaponInstance): number {
  const spec = WEAPON_SPECS[weapon.id];
  if (spec.fireMode === 'melee' || spec.fireMode === 'utility') {
    return 0;
  }

  let spread = spec.baseSpread;
  if (actor.crouching) {
    spread *= 0.72;
  }
  if (weapon.silenced) {
    spread *= 0.92;
  }

  // Unscoped AWP penalty
  if (spec.id === 'awp' && actor.scopeLevel === 0) {
    spread += 0.045;
  }

  // Movement & airborne penalties
  const vx = Number.isFinite(actor.velocity.x) ? actor.velocity.x : 0;
  const vz = Number.isFinite(actor.velocity.z) ? actor.velocity.z : 0;
  const horizSpeed = Math.hypot(vx, vz);
  if (!actor.grounded) {
    spread += spec.jumpSpreadPenalty;
  } else if (horizSpeed > 0.8) {
    const moveFactor = Math.min(1, horizSpeed / 7.0);
    spread += spec.moveSpreadPenalty * moveFactor;
  }

  // Recoil accumulation
  const safeRecoilShots = Number.isFinite(actor.recoilShots) ? Math.max(0, actor.recoilShots) : 0;
  spread += safeRecoilShots * spec.recoilPerShot * 0.55;

  // Burst fire slight extra spread
  if (weapon.burstMode) {
    spread += 0.008;
  }

  return Number.isFinite(spread) ? Math.max(0, Math.min(0.22, spread)) : 0.22;
}

export function applySpreadToDirection(dir: Vec3, spread: number): Vec3 {
  if (spread <= 0.00001) return dir;

  // Pick a random point in a disk using two averaged randoms for central weighting
  const angle = Math.random() * Math.PI * 2;
  const radius = ((Math.random() + Math.random()) * 0.5) * spread;
  const sx = Math.cos(angle) * radius;
  const sy = Math.sin(angle) * radius;

  // Orthonormal basis around dir
  const upRef: Vec3 = Math.abs(dir.y) > 0.95 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  // right = normalize(cross(dir, upRef))
  const rx = dir.y * upRef.z - dir.z * upRef.y;
  const ry = dir.z * upRef.x - dir.x * upRef.z;
  const rz = dir.x * upRef.y - dir.y * upRef.x;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  const right = { x: rx / rLen, y: ry / rLen, z: rz / rLen };

  // up = cross(right, dir)
  const ux = right.y * dir.z - right.z * dir.y;
  const uy = right.z * dir.x - right.x * dir.z;
  const uz = right.x * dir.y - right.y * dir.x;

  const fx = dir.x + right.x * sx + ux * sy;
  const fy = dir.y + right.y * sx + uy * sy;
  const fz = dir.z + right.z * sx + uz * sy;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  return { x: fx / fLen, y: fy / fLen, z: fz / fLen };
}

export function calculateBulletDamage(
  spec: WeaponSpec,
  hitbox: HitboxZone,
  distance: number,
  target: ActorState,
  silenced?: boolean
): { hpDamage: number; armorDamage: number } {
  const safeDist = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  const safeArmor = Number.isFinite(target.armor) ? Math.max(0, target.armor) : 0;

  let zoneMult = 1.0;
  if (hitbox === 'head') zoneMult = spec.headshotMultiplier;
  else if (hitbox === 'stomach') zoneMult = 1.25;
  else if (hitbox === 'limb') zoneMult = 0.75;

  // Gentle range falloff for non-snipers
  let falloff = 1.0;
  if (spec.id !== 'awp' && spec.fireMode !== 'melee' && safeDist > 18) {
    falloff = Math.max(0.65, Math.pow(0.985, (safeDist - 18) / 3));
  }
  if (silenced) {
    falloff *= 0.95;
  }

  const rawDamage = spec.damage * zoneMult * falloff;

  const armorProtects =
    safeArmor > 0 &&
    (hitbox === 'chest' || hitbox === 'stomach' || (hitbox === 'head' && target.hasHelmet));

  if (!armorProtects) {
    return { hpDamage: Math.max(1, Math.round(rawDamage)), armorDamage: 0 };
  }

  let hpDmg = rawDamage * spec.armorPenetration;
  let armorDmg = (rawDamage - hpDmg) * 0.5;

  if (armorDmg > safeArmor) {
    const bleed = (armorDmg - safeArmor) * 2;
    hpDmg += bleed;
    armorDmg = safeArmor;
  }

  return {
    hpDamage: Math.max(1, Math.round(hpDmg)),
    armorDamage: Math.round(armorDmg),
  };
}

export function normalizeAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  const twoPi = Math.PI * 2;
  let a = (((angle + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
  if (a <= -Math.PI) a += twoPi;
  return a;
}
