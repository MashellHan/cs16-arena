import {
  ActorState,
  GrenadeProjectile,
  MapDefinition,
  PlayerInputState,
  RaycastHit,
  SmokeCloud,
  Vec3,
  PhysicsEnginePort,
} from '@cs16/shared';

export const DUST_ARENA_MAP: MapDefinition = {
  name: 'de_dust_arena',
  bounds: { minX: -55, maxX: 55, minZ: -65, maxZ: 65 },
  colliders: [
    // Perimeter walls
    { id: 'wall_n', minX: -55, minY: 0, minZ: -65, maxX: 55, maxY: 12, maxZ: -63, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'wall_s', minX: -55, minY: 0, minZ: 63, maxX: 55, maxY: 12, maxZ: 65, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'wall_w', minX: -55, minY: 0, minZ: -63, maxX: -53, maxY: 12, maxZ: 63, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'wall_e', minX: 53, minY: 0, minZ: -63, maxX: 55, maxY: 12, maxZ: 63, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    // Mid doors & A/B cover blocks (scaffold placeholder; cs-engine will expand full Dust2 geometry)
    { id: 'mid_door_l', minX: -8, minY: 0, minZ: -2, maxX: -1.6, maxY: 4.5, maxZ: 0, material: 'door_metal', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'mid_door_r', minX: 1.6, minY: 0, minZ: -2, maxX: 8, maxY: 4.5, maxZ: 0, material: 'door_metal', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'a_crate_1', minX: 30, minY: 0, minZ: -38, maxX: 34, maxY: 2.2, maxZ: -34, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'b_crate_1', minX: -38, minY: 0, minZ: -38, maxX: -34, maxY: 2.2, maxZ: -34, material: 'crate_metal', blocksBullets: true, blocksMovement: true },
  ],
  bombSites: [
    { id: 'A', center: { x: 34, y: 0, z: -36 }, minX: 26, maxX: 44, minY: 0, maxY: 5, minZ: -46, maxZ: -28 },
    { id: 'B', center: { x: -36, y: 0, z: -36 }, minX: -46, maxX: -26, minY: 0, maxY: 5, minZ: -46, maxZ: -26 },
  ],
  spawns: [
    { team: 'CT', position: { x: 4, y: 0, z: -48 }, yaw: Math.PI },
    { team: 'CT', position: { x: 0, y: 0, z: -50 }, yaw: Math.PI },
    { team: 'CT', position: { x: -4, y: 0, z: -48 }, yaw: Math.PI },
    { team: 'CT', position: { x: 8, y: 0, z: -50 }, yaw: Math.PI },
    { team: 'CT', position: { x: -8, y: 0, z: -50 }, yaw: Math.PI },
    { team: 'T', position: { x: 0, y: 0, z: 50 }, yaw: 0 },
    { team: 'T', position: { x: 4, y: 0, z: 52 }, yaw: 0 },
    { team: 'T', position: { x: -4, y: 0, z: 52 }, yaw: 0 },
    { team: 'T', position: { x: 8, y: 0, z: 50 }, yaw: 0 },
    { team: 'T', position: { x: -8, y: 0, z: 50 }, yaw: 0 },
  ],
  waypoints: [
    { id: 't_spawn', position: { x: 0, y: 0, z: 48 }, neighbors: ['mid_south', 'a_long_start', 'b_tunnel_entry'], area: 'T_SPAWN' },
    { id: 'mid_south', position: { x: 0, y: 0, z: 24 }, neighbors: ['t_spawn', 'mid_doors', 'catwalk'], area: 'MID' },
    { id: 'mid_doors', position: { x: 0, y: 0, z: 0 }, neighbors: ['mid_south', 'ct_mid'], area: 'MID_DOORS', cover: true },
    { id: 'ct_mid', position: { x: 0, y: 0, z: -28 }, neighbors: ['mid_doors', 'ct_spawn', 'b_site', 'a_site'], area: 'CT_SPAWN' },
    { id: 'ct_spawn', position: { x: 0, y: 0, z: -48 }, neighbors: ['ct_mid', 'a_site', 'b_site'], area: 'CT_SPAWN' },
    { id: 'catwalk', position: { x: 16, y: 0, z: -8 }, neighbors: ['mid_south', 'a_site'], area: 'CATWALK' },
    { id: 'a_long_start', position: { x: 32, y: 0, z: 32 }, neighbors: ['t_spawn', 'a_long_mid'], area: 'A_LONG' },
    { id: 'a_long_mid', position: { x: 38, y: 0, z: 0 }, neighbors: ['a_long_start', 'a_site'], area: 'A_LONG' },
    { id: 'a_site', position: { x: 34, y: 0, z: -36 }, neighbors: ['a_long_mid', 'catwalk', 'ct_spawn', 'ct_mid'], area: 'A_SITE', cover: true },
    { id: 'b_tunnel_entry', position: { x: -30, y: 0, z: 26 }, neighbors: ['t_spawn', 'b_tunnels'], area: 'B_TUNNELS' },
    { id: 'b_tunnels', position: { x: -36, y: 0, z: -6 }, neighbors: ['b_tunnel_entry', 'b_site'], area: 'B_TUNNELS' },
    { id: 'b_site', position: { x: -36, y: 0, z: -36 }, neighbors: ['b_tunnels', 'ct_mid', 'ct_spawn'], area: 'B_SITE', cover: true },
  ],
};

export class BasicPhysicsEngine implements PhysicsEnginePort {
  getMap(): MapDefinition {
    return DUST_ARENA_MAP;
  }

  stepActorMovement(actor: ActorState, input: PlayerInputState, dt: number): void {
    const speed = input.crouch ? 3.5 : input.walk ? 4.2 : 7.0;
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    const moveX = (-sin * input.forward + cos * input.strafe) * speed;
    const moveZ = (-cos * input.forward - sin * input.strafe) * speed;

    actor.velocity.x = moveX;
    actor.velocity.z = moveZ;
    actor.position.x = Math.max(-52, Math.min(52, actor.position.x + moveX * dt));
    actor.position.z = Math.max(-62, Math.min(62, actor.position.z + moveZ * dt));

    if (input.jump && actor.grounded) {
      actor.velocity.y = 6.2;
      actor.grounded = false;
    }
    actor.velocity.y -= 18 * dt;
    actor.position.y += actor.velocity.y * dt;
    if (actor.position.y <= 0) {
      actor.position.y = 0;
      actor.velocity.y = 0;
      actor.grounded = true;
    }
    actor.yaw = input.yaw;
    actor.pitch = input.pitch;
    actor.crouching = input.crouch;
  }

  raycastWorldAndActors(
    origin: Vec3,
    direction: Vec3,
    maxDist: number,
    ignoreActorId: string,
    actors: ActorState[]
  ): RaycastHit {
    let closest: RaycastHit = {
      hit: false,
      distance: maxDist,
      point: {
        x: origin.x + direction.x * maxDist,
        y: origin.y + direction.y * maxDist,
        z: origin.z + direction.z * maxDist,
      },
      normal: { x: 0, y: 1, z: 0 },
    };

    for (const actor of actors) {
      if (!actor.alive || actor.id === ignoreActorId) continue;
      const center = { x: actor.position.x, y: actor.position.y + 1.1, z: actor.position.z };
      const ox = center.x - origin.x;
      const oy = center.y - origin.y;
      const oz = center.z - origin.z;
      const t = ox * direction.x + oy * direction.y + oz * direction.z;
      if (t < 0 || t > closest.distance) continue;
      const px = origin.x + direction.x * t - center.x;
      const py = origin.y + direction.y * t - center.y;
      const pz = origin.z + direction.z * t - center.z;
      const distSq = px * px + pz * pz;
      if (distSq < 0.22 && Math.abs(py) < 0.9) {
        const hitY = origin.y + direction.y * t - actor.position.y;
        closest = {
          hit: true,
          distance: t,
          point: { x: origin.x + direction.x * t, y: origin.y + direction.y * t, z: origin.z + direction.z * t },
          normal: { x: -direction.x, y: 0, z: -direction.z },
          actorId: actor.id,
          hitbox: hitY > 1.48 ? 'head' : hitY > 0.9 ? 'chest' : 'limb',
        };
      }
    }

    return closest;
  }

  hasLineOfSight(from: Vec3, to: Vec3, _smokes?: SmokeCloud[]): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    return dist < 95;
  }

  stepGrenades(
    grenades: GrenadeProjectile[],
    dt: number,
    nowSec: number
  ): Array<{ grenade: GrenadeProjectile; event: 'detonate' }> {
    const events: Array<{ grenade: GrenadeProjectile; event: 'detonate' }> = [];
    for (const g of grenades) {
      if (g.detonated) continue;
      g.velocity.y -= 15 * dt;
      g.position.x += g.velocity.x * dt;
      g.position.y += g.velocity.y * dt;
      g.position.z += g.velocity.z * dt;
      if (g.position.y < 0.1) {
        g.position.y = 0.1;
        g.velocity.y = Math.abs(g.velocity.y) * 0.45;
        g.velocity.x *= 0.7;
        g.velocity.z *= 0.7;
      }
      if (nowSec >= g.detonateAt) {
        g.detonated = true;
        events.push({ grenade: g, event: 'detonate' });
      }
    }
    return events;
  }
}
