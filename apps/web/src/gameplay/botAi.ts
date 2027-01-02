import {
  ActorState,
  BombSiteZone,
  BombState,
  BotDifficulty,
  MapDefinition,
  MapWaypoint,
  PhysicsEnginePort,
  PlayerInputState,
  RoundPhase,
  SmokeCloud,
  Team,
  Vec3,
  WEAPON_SPECS,
  WaypointArea,
  WeaponId,
  WeaponSlot,
} from '@cs16/shared';
import { normalizeAngle } from './combat';

interface DifficultyProfile {
  reactionTimeSec: number;
  aimJitterRad: number;
  headshotChance: number;
  burstShotsMax: number;
  burstPauseSec: number;
  sightRange: number;
  turnSpeedRadPerSec: number;
}

const DIFFICULTY_PROFILES: Record<BotDifficulty, DifficultyProfile> = {
  easy: {
    reactionTimeSec: 0.58,
    aimJitterRad: 0.088,
    headshotChance: 0.1,
    burstShotsMax: 3,
    burstPauseSec: 0.42,
    sightRange: 44,
    turnSpeedRadPerSec: 4.5,
  },
  normal: {
    reactionTimeSec: 0.3,
    aimJitterRad: 0.042,
    headshotChance: 0.24,
    burstShotsMax: 5,
    burstPauseSec: 0.26,
    sightRange: 66,
    turnSpeedRadPerSec: 7.5,
  },
  hard: {
    reactionTimeSec: 0.14,
    aimJitterRad: 0.017,
    headshotChance: 0.44,
    burstShotsMax: 7,
    burstPauseSec: 0.16,
    sightRange: 88,
    turnSpeedRadPerSec: 11.5,
  },
};

interface BotMemory {
  assignedSite: 'A' | 'B';
  roleAreas: WaypointArea[];
  targetWaypointId: string | null;
  path: string[];
  pathIndex: number;
  boughtThisRound: boolean;
  targetEnemyId: string | null;
  firstSpottedAt: number;
  lastEnemyPos: Vec3 | null;
  lastEnemySeenAt: number;
  jitterYaw: number;
  jitterPitch: number;
  nextJitterAt: number;
  burstPauseUntil: number;
  burstCount: number;
  strafeDir: number;
  nextStrafeSwitchAt: number;
  stuckCheckPos: Vec3;
  stuckCheckAt: number;
  unstickUntil: number;
  unstickStrafe: number;
  nextGrenadeAt: number;
  damagedByActorId: string | null;
  damagedAt: number;
}

export interface BotBuyCallbacks {
  buyWeaponForActor: (actor: ActorState, weaponId: WeaponId) => boolean;
  buyEquipmentForActor: (
    actor: ActorState,
    item: 'kevlar' | 'kevlarHelmet' | 'defuseKit'
  ) => boolean;
  selectSlotForActor: (actor: ActorState, slot: WeaponSlot) => void;
}

export interface BotTickContext {
  phase: RoundPhase;
  roundNumber: number;
  difficulty: BotDifficulty;
  nowSec: number;
  dt: number;
  actors: ActorState[];
  bomb: BombState;
  smokes: SmokeCloud[];
  physics: PhysicsEnginePort;
  map: MapDefinition;
  buyCallbacks: BotBuyCallbacks;
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function distXZ(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function segmentIntersectsSmoke(a: Vec3, b: Vec3, smokes: SmokeCloud[]): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dy * dy + dz * dz;
  if (lenSq < 0.0001) return false;

  for (const s of smokes) {
    const centerY = s.position.y + 1.2;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((s.position.x - a.x) * dx + (centerY - a.y) * dy + (s.position.z - a.z) * dz) / lenSq
      )
    );
    const px = a.x + dx * t - s.position.x;
    const py = a.y + dy * t - centerY;
    const pz = a.z + dz * t - s.position.z;
    if (px * px + py * py + pz * pz <= s.radius * s.radius * 0.85) {
      return true;
    }
  }
  return false;
}

function segmentIntersectsBox(
  a: Vec3,
  b: Vec3,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;

  let tMin = 0;
  let tMax = 1;

  const checkAxis = (origin: number, dir: number, minB: number, maxB: number): boolean => {
    if (Math.abs(dir) < 1e-6) {
      return origin >= minB && origin <= maxB;
    }
    let t1 = (minB - origin) / dir;
    let t2 = (maxB - origin) / dir;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    return tMin <= tMax;
  };

  if (!checkAxis(a.x, dx, minX, maxX)) return false;
  if (!checkAxis(a.y, dy, minY, maxY)) return false;
  if (!checkAxis(a.z, dz, minZ, maxZ)) return false;
  return tMin <= tMax && tMax >= 0 && tMin <= 1;
}

export class BotBrainManager {
  private memories = new Map<string, BotMemory>();
  private roundTAttackSite: 'A' | 'B' = 'A';
  private lastRoundConfigured = 0;

  resetForRound(roundNumber: number, actors: ActorState[], map: MapDefinition): void {
    this.lastRoundConfigured = roundNumber;
    this.roundTAttackSite = Math.random() < 0.54 ? 'A' : 'B';
    this.memories.clear();

    const ctBots = actors.filter((a) => !a.isPlayer && a.team === 'CT');
    const tBots = actors.filter((a) => !a.isPlayer && a.team === 'T');

    const ctAssignments: WaypointArea[][] = [
      ['A_SITE', 'A_LONG'],
      ['B_SITE', 'B_TUNNELS'],
      ['CATWALK', 'A_SITE'],
      ['MID_DOORS', 'MID'],
      ['B_SITE', 'CT_SPAWN'],
    ];

    const tAttackA: WaypointArea[][] = [
      ['A_LONG', 'A_SITE'],
      ['CATWALK', 'A_SITE'],
      ['A_LONG', 'A_SITE'],
      ['MID', 'CATWALK', 'A_SITE'],
      ['A_SITE', 'A_LONG'],
    ];

    const tAttackB: WaypointArea[][] = [
      ['B_TUNNELS', 'B_SITE'],
      ['B_TUNNELS', 'B_SITE'],
      ['MID', 'B_TUNNELS', 'B_SITE'],
      ['B_TUNNELS', 'B_SITE'],
      ['B_SITE', 'B_TUNNELS'],
    ];

    ctBots.forEach((bot, idx) => {
      const roleAreas = ctAssignments[idx % ctAssignments.length];
      const targetSite: 'A' | 'B' = roleAreas.includes('B_SITE') ? 'B' : 'A';
      this.memories.set(bot.id, this.createMemory(bot, targetSite, roleAreas, map));
    });

    tBots.forEach((bot, idx) => {
      const pool = this.roundTAttackSite === 'A' ? tAttackA : tAttackB;
      const roleAreas = pool[idx % pool.length];
      this.memories.set(bot.id, this.createMemory(bot, this.roundTAttackSite, roleAreas, map));
    });
  }

  notifyBotDamaged(victimId: string, attackerId: string, nowSec: number): void {
    const mem = this.memories.get(victimId);
    if (!mem) return;
    mem.damagedByActorId = attackerId;
    mem.damagedAt = nowSec;
  }

  private createMemory(
    bot: ActorState,
    assignedSite: 'A' | 'B',
    roleAreas: WaypointArea[],
    _map: MapDefinition
  ): BotMemory {
    return {
      assignedSite,
      roleAreas,
      targetWaypointId: null,
      path: [],
      pathIndex: 0,
      boughtThisRound: false,
      targetEnemyId: null,
      firstSpottedAt: 0,
      lastEnemyPos: null,
      lastEnemySeenAt: -10,
      jitterYaw: 0,
      jitterPitch: 0,
      nextJitterAt: 0,
      burstPauseUntil: 0,
      burstCount: 0,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      nextStrafeSwitchAt: 0,
      stuckCheckPos: { ...bot.position },
      stuckCheckAt: -1,
      unstickUntil: 0,
      unstickStrafe: 1,
      nextGrenadeAt: -1,
      damagedByActorId: null,
      damagedAt: -10,
    };
  }

  private getOrCreateMemory(bot: ActorState, map: MapDefinition): BotMemory {
    let mem = this.memories.get(bot.id);
    if (!mem) {
      const roleAreas: WaypointArea[] =
        bot.team === 'CT' ? ['A_SITE', 'B_SITE'] : ['A_LONG', 'A_SITE'];
      mem = this.createMemory(bot, this.roundTAttackSite, roleAreas, map);
      this.memories.set(bot.id, mem);
    }
    return mem;
  }

  runFreezeBuy(ctx: BotTickContext): void {
    if (this.lastRoundConfigured !== ctx.roundNumber) {
      this.resetForRound(ctx.roundNumber, ctx.actors, ctx.map);
    }

    const ctAwps = ctx.actors.filter((a) => a.team === 'CT' && a.weapons[1]?.id === 'awp').length;
    const tAwps = ctx.actors.filter((a) => a.team === 'T' && a.weapons[1]?.id === 'awp').length;
    let ctAwpCount = ctAwps;
    let tAwpCount = tAwps;

    for (const bot of ctx.actors) {
      if (bot.isPlayer || !bot.alive) continue;
      const mem = this.getOrCreateMemory(bot, ctx.map);
      if (mem.boughtThisRound) continue;
      mem.boughtThisRound = true;

      const { buyWeaponForActor, buyEquipmentForActor, selectSlotForActor } = ctx.buyCallbacks;
      const isPistolRound = ctx.roundNumber === 1;

      if (isPistolRound) {
        const roll = Math.random();
        if (roll < 0.5) {
          buyEquipmentForActor(bot, 'kevlar');
        } else if (roll < 0.8) {
          buyWeaponForActor(bot, 'deagle');
        } else {
          if (bot.team === 'CT') buyEquipmentForActor(bot, 'defuseKit');
          buyWeaponForActor(bot, 'hegrenade');
        }
      } else {
        const hasRifle =
          bot.weapons[1]?.id === 'ak47' ||
          bot.weapons[1]?.id === 'm4a1' ||
          bot.weapons[1]?.id === 'awp';

        if (!hasRifle) {
          const teamAwpCount = bot.team === 'CT' ? ctAwpCount : tAwpCount;
          if (
            bot.money >= 5750 &&
            ctx.difficulty !== 'easy' &&
            teamAwpCount < 1 &&
            Math.random() < 0.25
          ) {
            if (buyWeaponForActor(bot, 'awp')) {
              if (bot.team === 'CT') ctAwpCount++;
              else tAwpCount++;
            }
          } else if (bot.team === 'T' && bot.money >= 3200) {
            buyWeaponForActor(bot, 'ak47');
          } else if (bot.team === 'CT' && bot.money >= 3750) {
            buyWeaponForActor(bot, 'm4a1');
          } else if (bot.money >= 2150 && !bot.weapons[1]) {
            buyWeaponForActor(bot, 'mp5');
          } else if (bot.money >= 1450 && !bot.weapons[1]) {
            buyWeaponForActor(bot, 'deagle');
          }
        }

        // Armor & Helmet
        if (bot.armor < 80 || !bot.hasHelmet) {
          if (bot.money >= 1000) buyEquipmentForActor(bot, 'kevlarHelmet');
          else if (bot.money >= 650 && bot.armor < 50) buyEquipmentForActor(bot, 'kevlar');
        }

        // Defuse Kit
        if (bot.team === 'CT' && !bot.hasDefuseKit && bot.money >= 200 && Math.random() < 0.65) {
          buyEquipmentForActor(bot, 'defuseKit');
        }

        // Utility grenades
        if (!bot.weapons[5] && bot.money >= 500) {
          const nadeRoll = Math.random();
          if (nadeRoll < 0.45) buyWeaponForActor(bot, 'hegrenade');
          else if (nadeRoll < 0.75) buyWeaponForActor(bot, 'flashbang');
          else buyWeaponForActor(bot, 'smokegrenade');
        }
      }

      if (bot.weapons[1]) selectSlotForActor(bot, 1);
      else selectSlotForActor(bot, 2);
    }
  }

  decideBotInput(bot: ActorState, ctx: BotTickContext): PlayerInputState {
    const idle: PlayerInputState = {
      forward: 0,
      strafe: 0,
      jump: false,
      crouch: false,
      walk: false,
      fire: false,
      altFire: false,
      reload: false,
      use: false,
      yaw: bot.yaw,
      pitch: 0,
    };

    if (!bot.alive || ctx.phase === 'LOBBY' || ctx.phase === 'FREEZE') {
      return idle;
    }

    const mem = this.getOrCreateMemory(bot, ctx.map);
    const profile = DIFFICULTY_PROFILES[ctx.difficulty];
    const now = ctx.nowSec;

    // Flashbang blindness
    if (now < bot.flashBlindUntil) {
      return {
        ...idle,
        forward: -0.5,
        strafe: mem.strafeDir * 0.6,
        crouch: true,
        yaw: bot.yaw + Math.sin(now * 6) * 0.04,
        pitch: 0.15,
      };
    }

    // 1. Scan for visible enemies
    const visibleEnemy = this.findBestVisibleEnemy(bot, mem, profile, ctx);

    // 2. Check C4 planting (T) or C4 defusing (CT)
    if (
      ctx.phase === 'LIVE' &&
      !ctx.bomb.planted &&
      bot.team === 'T' &&
      ctx.bomb.carrierId === bot.id
    ) {
      const siteZone = this.findBombSiteContaining(bot.position, ctx.map.bombSites);
      const enemyVeryClose =
        visibleEnemy !== null && distXZ(bot.position, visibleEnemy.position) < 13;

      if (siteZone && !enemyVeryClose) {
        // Switch to C4 and plant!
        if (bot.activeSlot !== 4 && bot.weapons[4]) {
          ctx.buyCallbacks.selectSlotForActor(bot, 4);
        }
        return {
          ...idle,
          crouch: true,
          fire: true,
          yaw: bot.yaw,
          pitch: 0.35,
        };
      } else if (bot.activeSlot === 4) {
        ctx.buyCallbacks.selectSlotForActor(bot, bot.weapons[1] ? 1 : 2);
      }
    }

    // CT Defuse logic when bomb is planted
    if (ctx.phase === 'BOMB_PLANTED' && ctx.bomb.planted && ctx.bomb.position && bot.team === 'CT') {
      const isDesignatedDefuser = this.isDesignatedDefuser(bot, ctx.actors, ctx.bomb);
      const dToBomb = distXZ(bot.position, ctx.bomb.position);
      const dyToBomb = Math.abs(bot.position.y - ctx.bomb.position.y);

      if (isDesignatedDefuser && dToBomb <= 2.35 && dyToBomb <= 2.2) {
        const desperate = ctx.bomb.remainingSec < (bot.hasDefuseKit ? 6.5 : 11.5);
        const enemyClose = visibleEnemy !== null && distXZ(bot.position, visibleEnemy.position) < 14;
        if (!enemyClose || desperate || ctx.bomb.defusingActorId === bot.id) {
          const toBombYaw = Math.atan2(
            -(ctx.bomb.position.x - bot.position.x),
            -(ctx.bomb.position.z - bot.position.z)
          );
          return {
            ...idle,
            crouch: true,
            use: true,
            yaw: this.stepAngle(bot.yaw, toBombYaw, profile.turnSpeedRadPerSec * ctx.dt),
            pitch: 0.45,
          };
        }
      }
    }

    // 3. Determine navigation goal
    const moveGoal = this.computeMoveGoal(bot, mem, ctx);
    let forward = 0;
    let strafe = 0;
    let jump = false;
    let crouch = false;
    let fire = false;
    let reload = false;
    let desiredYaw = bot.yaw;
    let desiredPitch = 0;

    // Anchor per-round timers to the live simulation clock on the first active tick of a round
    if (mem.stuckCheckAt < 0) {
      mem.stuckCheckPos = { ...bot.position };
      mem.stuckCheckAt = now + 0.85;
    }
    if (mem.nextGrenadeAt < 0) {
      mem.nextGrenadeAt = now + 6 + Math.random() * 6;
    }

    // Anti-stuck check (only when the bot is actively trying to navigate toward a goal)
    const wantsToMove = moveGoal !== null && distXZ(bot.position, moveGoal) > 1.2;
    if (!wantsToMove) {
      mem.stuckCheckPos = { ...bot.position };
      mem.stuckCheckAt = now + 0.85;
    } else if (now >= mem.stuckCheckAt) {
      const moved = distXZ(bot.position, mem.stuckCheckPos);
      if (moved < 0.35 && now > 2.0 && (!visibleEnemy || distXZ(bot.position, visibleEnemy.position) > 8)) {
        mem.unstickUntil = now + 0.55;
        mem.unstickStrafe = Math.random() < 0.5 ? 1 : -1;
        mem.path = [];
      }
      mem.stuckCheckPos = { ...bot.position };
      mem.stuckCheckAt = now + 0.85;
    }

    if (now < mem.unstickUntil) {
      forward = 0.6;
      strafe = mem.unstickStrafe;
      jump = Math.random() < 0.15;
    } else if (moveGoal) {
      const dx = moveGoal.x - bot.position.x;
      const dz = moveGoal.z - bot.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.2) {
        const moveYaw = Math.atan2(-dx, -dz);
        desiredYaw = moveYaw;
        // Convert world direction into local forward/strafe relative to bot.yaw
        const rel = normalizeAngle(moveYaw - bot.yaw);
        forward = Math.cos(rel);
        strafe = -Math.sin(rel);
      }
    }

    // 4. Combat overrides aim & firing
    if (visibleEnemy) {
      if (mem.targetEnemyId !== visibleEnemy.id) {
        mem.targetEnemyId = visibleEnemy.id;
        mem.firstSpottedAt = now;
        mem.burstCount = 0;
      }
      mem.lastEnemyPos = { ...visibleEnemy.position };
      mem.lastEnemySeenAt = now;

      // Ensure combat weapon is selected
      this.ensureBestCombatWeapon(bot, dist3(bot.position, visibleEnemy.position), ctx);

      const active = bot.weapons[bot.activeSlot];
      const spec = active ? WEAPON_SPECS[active.id] : WEAPON_SPECS.knife;

      // Reload if empty
      if (active && spec.magazineSize > 0 && active.ammoInMag === 0 && active.ammoReserve > 0) {
        reload = true;
      }

      // Compute aim angles toward enemy head/chest
      if (now >= mem.nextJitterAt) {
        const aimHead = Math.random() < profile.headshotChance;
        mem.jitterYaw = (Math.random() * 2 - 1) * profile.aimJitterRad;
        mem.jitterPitch =
          (aimHead ? 0.02 : -0.025) + (Math.random() * 2 - 1) * profile.aimJitterRad * 0.7;
        mem.nextJitterAt = now + 0.22 + Math.random() * 0.15;
      }

      const enemyDist = dist3(bot.position, visibleEnemy.position);
      const targetHeight = visibleEnemy.crouching ? 1.05 : 1.45;
      const botEyeY = bot.position.y + (bot.crouching ? 1.15 : 1.65);
      const dx = visibleEnemy.position.x - bot.position.x;
      const dy = visibleEnemy.position.y + targetHeight - botEyeY;
      const dz = visibleEnemy.position.z - bot.position.z;
      const horiz = Math.hypot(dx, dz) || 1;

      desiredYaw = Math.atan2(-dx, -dz) + mem.jitterYaw;
      desiredPitch = Math.atan2(dy, horiz) + mem.jitterPitch;

      // Tactical combat movement: strafe & crouch on mid range
      if (enemyDist < 16 && spec.fireMode !== 'melee') {
        if (now >= mem.nextStrafeSwitchAt) {
          mem.strafeDir = Math.random() < 0.5 ? 1 : -1;
          mem.nextStrafeSwitchAt = now + 0.55 + Math.random() * 0.6;
        }
        forward = enemyDist > 12 ? 0.35 : enemyDist < 5 ? -0.35 : 0;
        strafe = mem.strafeDir * 0.7;
        crouch = enemyDist > 13 && enemyDist < 28 && ctx.difficulty !== 'easy';
      } else if (spec.fireMode === 'melee') {
        forward = 1;
        strafe = 0;
      } else {
        // Long range: stop moving briefly to shoot accurately
        forward *= 0.25;
        strafe *= 0.25;
        crouch = ctx.difficulty === 'hard' && enemyDist > 18;
      }

      // Reaction & burst control
      const reacted = now - mem.firstSpottedAt >= profile.reactionTimeSec;
      const angleErr = Math.abs(normalizeAngle(desiredYaw - bot.yaw));

      if (reacted && angleErr < 0.26 && now >= bot.reloadingUntil) {
        if (
          active &&
          active.id !== 'c4' &&
          spec.fireMode !== 'utility' &&
          (spec.magazineSize === 0 || active.ammoInMag > 0)
        ) {
          if (now >= mem.burstPauseUntil) {
            fire = true;
            if (now >= bot.nextFireAt) {
              mem.burstCount++;
              if (spec.fireMode === 'auto' && mem.burstCount >= profile.burstShotsMax) {
                mem.burstCount = 0;
                mem.burstPauseUntil = now + profile.burstPauseSec;
              }
            }
          }
        }
      }

      // Grenade throw opportunity if enemy at medium range
      if (
        !fire &&
        bot.weapons[5] &&
        now >= mem.nextGrenadeAt &&
        now >= bot.nextFireAt &&
        bot.reloadingUntil === 0 &&
        enemyDist > 12 &&
        enemyDist < 26 &&
        Math.random() < 0.04
      ) {
        ctx.buyCallbacks.selectSlotForActor(bot, 5);
        fire = true;
        mem.nextGrenadeAt = now + 18;
      }
    } else {
      mem.targetEnemyId = null;
      // Reload out of combat if low on mag
      const active = bot.weapons[bot.activeSlot];
      if (active) {
        const spec = WEAPON_SPECS[active.id];
        if (
          spec.magazineSize > 0 &&
          active.ammoInMag < spec.magazineSize * 0.45 &&
          active.ammoReserve > 0 &&
          now >= bot.reloadingUntil
        ) {
          reload = true;
        }
      }
      this.ensureBestCombatWeapon(bot, 20, ctx);
    }

    const nextYaw = this.stepAngle(bot.yaw, desiredYaw, profile.turnSpeedRadPerSec * ctx.dt);
    const nextPitch = Math.max(
      -1.2,
      Math.min(1.2, bot.pitch + (desiredPitch - bot.pitch) * Math.min(1, 10 * ctx.dt))
    );

    return {
      forward: Math.max(-1, Math.min(1, forward)),
      strafe: Math.max(-1, Math.min(1, strafe)),
      jump,
      crouch,
      walk: false,
      fire,
      altFire: false,
      reload,
      use: false,
      yaw: nextYaw,
      pitch: nextPitch,
    };
  }

  private ensureBestCombatWeapon(bot: ActorState, enemyDist: number, ctx: BotTickContext): void {
    const active = bot.weapons[bot.activeSlot];
    if (active && active.id === 'c4') {
      // Keep C4 only when intentionally planting (handled before combat)
      if (bot.weapons[1]) ctx.buyCallbacks.selectSlotForActor(bot, 1);
      else if (bot.weapons[2]) ctx.buyCallbacks.selectSlotForActor(bot, 2);
      else ctx.buyCallbacks.selectSlotForActor(bot, 3);
      return;
    }

    const primary = bot.weapons[1];
    const secondary = bot.weapons[2];

    if (primary && (primary.ammoInMag > 0 || primary.ammoReserve > 0)) {
      if (bot.activeSlot !== 1) ctx.buyCallbacks.selectSlotForActor(bot, 1);
      return;
    }
    if (secondary && (secondary.ammoInMag > 0 || secondary.ammoReserve > 0)) {
      if (bot.activeSlot !== 2) ctx.buyCallbacks.selectSlotForActor(bot, 2);
      return;
    }
    if (bot.weapons[3] && bot.activeSlot !== 3) {
      ctx.buyCallbacks.selectSlotForActor(bot, 3);
    }
  }

  private findBestVisibleEnemy(
    bot: ActorState,
    mem: BotMemory,
    profile: DifficultyProfile,
    ctx: BotTickContext
  ): ActorState | null {
    const botEye: Vec3 = {
      x: bot.position.x,
      y: bot.position.y + (bot.crouching ? 1.15 : 1.65),
      z: bot.position.z,
    };
    const forwardX = -Math.sin(bot.yaw);
    const forwardZ = -Math.cos(bot.yaw);

    let best: ActorState | null = null;
    let bestScore = Infinity;

    for (const other of ctx.actors) {
      if (!other.alive || other.team === bot.team) continue;

      const d = dist3(bot.position, other.position);
      if (d > profile.sightRange) continue;

      const dx = other.position.x - bot.position.x;
      const dz = other.position.z - bot.position.z;
      const hLen = Math.hypot(dx, dz) || 1;
      const dot = (dx / hLen) * forwardX + (dz / hLen) * forwardZ;

      const recentlyHitMe =
        mem.damagedByActorId === other.id && ctx.nowSec - mem.damagedAt < 2.5;
      const inFov = dot > 0.25 || d < 9.5 || recentlyHitMe;
      if (!inFov) continue;

      const enemyEye: Vec3 = {
        x: other.position.x,
        y: other.position.y + (other.crouching ? 1.05 : 1.55),
        z: other.position.z,
      };

      if (!this.hasClearSight(botEye, enemyEye, ctx)) continue;

      const score = d - (mem.targetEnemyId === other.id ? 6 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }

    return best;
  }

  private hasClearSight(from: Vec3, to: Vec3, ctx: BotTickContext): boolean {
    if (!ctx.physics.hasLineOfSight(from, to, ctx.smokes)) return false;
    if (segmentIntersectsSmoke(from, to, ctx.smokes)) return false;

    for (const box of ctx.map.colliders) {
      if (box.blocksBullets === false) continue;
      if (
        segmentIntersectsBox(
          from,
          to,
          box.minX,
          box.minY,
          box.minZ,
          box.maxX,
          box.maxY,
          box.maxZ
        )
      ) {
        return false;
      }
    }
    return true;
  }

  private computeMoveGoal(bot: ActorState, mem: BotMemory, ctx: BotTickContext): Vec3 | null {
    // 1. If T and bomb is dropped with no carrier, closest T bot grabs it
    if (
      ctx.phase === 'LIVE' &&
      !ctx.bomb.planted &&
      !ctx.bomb.carrierId &&
      ctx.bomb.droppedPosition &&
      bot.team === 'T'
    ) {
      const aliveTs = ctx.actors.filter((a) => a.alive && a.team === 'T');
      let closestId = aliveTs[0]?.id;
      let minD = Infinity;
      for (const t of aliveTs) {
        const d = dist3(t.position, ctx.bomb.droppedPosition);
        if (d < minD) {
          minD = d;
          closestId = t.id;
        }
      }
      if (closestId === bot.id) {
        if (minD < 10 && Math.abs(bot.position.y - ctx.bomb.droppedPosition.y) <= 2.2) {
          return ctx.bomb.droppedPosition;
        }
        return this.followWaypointPath(
          bot,
          mem,
          this.findNearestWaypointId(ctx.bomb.droppedPosition, ctx.map.waypoints),
          ctx.map.waypoints
        );
      }
    }

    // 2. If bomb is planted:
    if (ctx.phase === 'BOMB_PLANTED' && ctx.bomb.planted && ctx.bomb.position && ctx.bomb.site) {
      const siteArea: WaypointArea = ctx.bomb.site === 'A' ? 'A_SITE' : 'B_SITE';
      if (bot.team === 'CT') {
        const isDefuser = this.isDesignatedDefuser(bot, ctx.actors, ctx.bomb);
        const d = distXZ(bot.position, ctx.bomb.position);
        const dy = Math.abs(bot.position.y - ctx.bomb.position.y);
        if (isDefuser && d < 12 && dy <= 2.2) {
          return ctx.bomb.position;
        }
        // Defuser or backup rotates to site
        const siteWp = this.pickAreaWaypoint(siteArea, ctx.map.waypoints);
        if (siteWp) {
          if (!isDefuser && distXZ(bot.position, ctx.bomb.position) < 7) {
            return null; // Hold near bomb site and cover
          }
          return this.followWaypointPath(bot, mem, siteWp.id, ctx.map.waypoints);
        }
        return ctx.bomb.position;
      } else {
        // T guards planted site
        const d = distXZ(bot.position, ctx.bomb.position);
        if (d < 8) {
          return null; // Hold site
        }
        const siteWp = this.pickAreaWaypoint(siteArea, ctx.map.waypoints);
        if (siteWp) {
          return this.followWaypointPath(bot, mem, siteWp.id, ctx.map.waypoints);
        }
        return ctx.bomb.position;
      }
    }

    // 3. Pre-plant T carrier walks directly into bomb site zone once near
    if (bot.team === 'T' && ctx.bomb.carrierId === bot.id && !ctx.bomb.planted) {
      const targetSite = ctx.map.bombSites.find((s) => s.id === mem.assignedSite);
      if (targetSite && distXZ(bot.position, targetSite.center) < 11) {
        return targetSite.center;
      }
    }

    // 4. Waypoint patrol / push
    if (!mem.targetWaypointId || mem.path.length === 0) {
      const targetWp = this.pickGoalWaypointForBot(bot, mem, ctx);
      if (targetWp) {
        mem.targetWaypointId = targetWp.id;
        const startId = this.findNearestWaypointId(bot.position, ctx.map.waypoints);
        mem.path = this.findShortestPath(startId, targetWp.id, ctx.map.waypoints);
        mem.pathIndex = 0;
      }
    }

    if (mem.path.length > 0 && mem.pathIndex < mem.path.length) {
      const wpId = mem.path[mem.pathIndex];
      const wp = ctx.map.waypoints.find((w) => w.id === wpId);
      if (wp) {
        if (distXZ(bot.position, wp.position) < 2.2) {
          mem.pathIndex++;
          if (mem.pathIndex >= mem.path.length) {
            // Reached destination! CT holds or rotates, T pushes site or hunts
            mem.targetWaypointId = null;
            mem.path = [];
            if (bot.team === 'CT' && Math.random() < 0.72) {
              return null; // Hold defensive angle briefly
            }
          }
        } else {
          return wp.position;
        }
      }
    }

    return null;
  }

  private followWaypointPath(
    bot: ActorState,
    mem: BotMemory,
    goalWpId: string | null,
    waypoints: MapWaypoint[]
  ): Vec3 | null {
    if (!goalWpId) return null;
    if (mem.targetWaypointId !== goalWpId || mem.path.length === 0) {
      mem.targetWaypointId = goalWpId;
      const startId = this.findNearestWaypointId(bot.position, waypoints);
      mem.path = this.findShortestPath(startId, goalWpId, waypoints);
      mem.pathIndex = 0;
    }
    if (mem.pathIndex < mem.path.length) {
      const wp = waypoints.find((w) => w.id === mem.path[mem.pathIndex]);
      if (wp) {
        if (distXZ(bot.position, wp.position) < 2.2 && mem.pathIndex < mem.path.length - 1) {
          mem.pathIndex++;
          return waypoints.find((w) => w.id === mem.path[mem.pathIndex])?.position ?? wp.position;
        }
        return wp.position;
      }
    }
    return null;
  }

  private pickGoalWaypointForBot(
    bot: ActorState,
    mem: BotMemory,
    ctx: BotTickContext
  ): MapWaypoint | null {
    const waypoints = ctx.map.waypoints;
    if (waypoints.length === 0) return null;

    if (bot.team === 'T') {
      const siteArea: WaypointArea = mem.assignedSite === 'A' ? 'A_SITE' : 'B_SITE';
      const siteWp = this.pickAreaWaypoint(siteArea, waypoints);
      if (bot.id === ctx.bomb.carrierId && siteWp) return siteWp;

      // Pick from roleAreas or hunt enemies if late in round
      if (mem.lastEnemyPos && ctx.nowSec - mem.lastEnemySeenAt < 8) {
        const nearEnemyId = this.findNearestWaypointId(mem.lastEnemyPos, waypoints);
        return waypoints.find((w) => w.id === nearEnemyId) ?? siteWp;
      }
      const candidates = waypoints.filter((w) => mem.roleAreas.includes(w.area));
      if (candidates.length > 0) {
        return candidates[Math.floor(Math.random() * candidates.length)];
      }
      return siteWp ?? waypoints[0];
    } else {
      // CT picks from role defense areas
      const candidates = waypoints.filter((w) => mem.roleAreas.includes(w.area));
      if (candidates.length > 0) {
        return candidates[Math.floor(Math.random() * candidates.length)];
      }
      return waypoints[0];
    }
  }

  private pickAreaWaypoint(area: WaypointArea, waypoints: MapWaypoint[]): MapWaypoint | null {
    const list = waypoints.filter((w) => w.area === area);
    if (list.length === 0) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  private findNearestWaypointId(pos: Vec3, waypoints: MapWaypoint[]): string {
    let bestId = waypoints[0]?.id ?? '';
    let bestDist = Infinity;
    for (const wp of waypoints) {
      const d = dist3(pos, wp.position);
      if (d < bestDist) {
        bestDist = d;
        bestId = wp.id;
      }
    }
    return bestId;
  }

  private findShortestPath(
    startId: string,
    goalId: string,
    waypoints: MapWaypoint[]
  ): string[] {
    if (!startId || !goalId) return [];
    if (startId === goalId) return [goalId];

    const byId = new Map<string, MapWaypoint>();
    for (const wp of waypoints) byId.set(wp.id, wp);

    const distMap = new Map<string, number>();
    const prev = new Map<string, string>();
    const unvisited = new Set<string>();

    for (const wp of waypoints) {
      distMap.set(wp.id, Infinity);
      unvisited.add(wp.id);
    }
    distMap.set(startId, 0);

    while (unvisited.size > 0) {
      let current: string | null = null;
      let minD = Infinity;
      for (const id of unvisited) {
        const d = distMap.get(id) ?? Infinity;
        if (d < minD) {
          minD = d;
          current = id;
        }
      }
      if (!current || minD === Infinity || current === goalId) break;
      unvisited.delete(current);

      const curWp = byId.get(current);
      if (!curWp) continue;
      for (const nbId of curWp.neighbors) {
        if (!unvisited.has(nbId)) continue;
        const nbWp = byId.get(nbId);
        if (!nbWp) continue;
        const alt = minD + dist3(curWp.position, nbWp.position);
        if (alt < (distMap.get(nbId) ?? Infinity)) {
          distMap.set(nbId, alt);
          prev.set(nbId, current);
        }
      }
    }

    const path: string[] = [];
    let u: string | undefined = goalId;
    while (u) {
      path.unshift(u);
      if (u === startId) break;
      u = prev.get(u);
    }
    return path[0] === startId ? path : [goalId];
  }

  private findBombSiteContaining(pos: Vec3, sites: BombSiteZone[]): BombSiteZone | null {
    for (const site of sites) {
      if (
        pos.x >= site.minX &&
        pos.x <= site.maxX &&
        pos.y >= site.minY &&
        pos.y <= site.maxY &&
        pos.z >= site.minZ &&
        pos.z <= site.maxZ
      ) {
        return site;
      }
    }
    return null;
  }

  private isDesignatedDefuser(bot: ActorState, actors: ActorState[], bomb: BombState): boolean {
    if (!bomb.position) return false;
    if (bomb.defusingActorId) {
      const defuser = actors.find((a) => a.id === bomb.defusingActorId && a.alive);
      if (defuser) return defuser.id === bot.id;
    }
    const aliveCTs = actors.filter((a) => a.alive && a.team === 'CT');
    let closestId: string | null = null;
    let minD = Infinity;
    for (const ct of aliveCTs) {
      const d = dist3(ct.position, bomb.position);
      if (d < minD) {
        minD = d;
        closestId = ct.id;
      }
    }
    return closestId === bot.id;
  }

  private stepAngle(current: number, target: number, maxStep: number): number {
    const diff = normalizeAngle(target - current);
    if (Math.abs(diff) <= maxStep) return target;
    return normalizeAngle(current + Math.sign(diff) * maxStep);
  }
}
