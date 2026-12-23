export type Team = 'CT' | 'T';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export type RoundPhase =
  | 'LOBBY'
  | 'FREEZE'
  | 'LIVE'
  | 'BOMB_PLANTED'
  | 'ROUND_END'
  | 'MATCH_END';

export type HitboxZone = 'head' | 'chest' | 'stomach' | 'limb';

export type WeaponSlot = 1 | 2 | 3 | 4 | 5;

export type WeaponId =
  | 'knife'
  | 'usp'
  | 'glock'
  | 'deagle'
  | 'mp5'
  | 'ak47'
  | 'm4a1'
  | 'awp'
  | 'c4'
  | 'hegrenade'
  | 'flashbang'
  | 'smokegrenade';

export type FireMode = 'semi' | 'auto' | 'burst' | 'bolt' | 'melee' | 'utility';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  id: string;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  material?:
    | 'sand'
    | 'sand_wall'
    | 'crate_wood'
    | 'crate_metal'
    | 'door_metal'
    | 'concrete'
    | 'brick'
    | 'arch_plaster'
    | 'wood_door'
    | 'slate_roof'
    | 'carpet_sand';
  blocksBullets?: boolean;
  blocksMovement?: boolean;
  penetrable?: boolean;
  label?: string;
}

export interface DecorativeProp {
  id: string;
  kind:
    | 'archway'
    | 'palm_or_pole'
    | 'car_wreck'
    | 'barrel'
    | 'awning'
    | 'balcony'
    | 'window_grille'
    | 'lamp_post'
    | 'sandbag'
    | 'crate_stack_angle'
    | 'dome_roof';
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  color?: number;
  material?: AABB['material'];
}

export interface BombSiteZone {
  id: 'A' | 'B';
  center: Vec3;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface SpawnPoint {
  team: Team;
  position: Vec3;
  yaw: number;
}

export type WaypointArea =
  | 'T_SPAWN'
  | 'CT_SPAWN'
  | 'MID'
  | 'MID_DOORS'
  | 'CATWALK'
  | 'A_LONG'
  | 'A_SITE'
  | 'B_TUNNELS'
  | 'B_SITE';

export interface MapWaypoint {
  id: string;
  position: Vec3;
  neighbors: string[];
  area: WaypointArea;
  cover?: boolean;
}

export interface MapDefinition {
  name: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliders: AABB[];
  props?: DecorativeProp[];
  bombSites: BombSiteZone[];
  spawns: SpawnPoint[];
  waypoints: MapWaypoint[];
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: WeaponSlot;
  teamRestriction: Team | 'BOTH';
  price: number;
  killAward: number;
  damage: number;
  armorPenetration: number;
  headshotMultiplier: number;
  fireRateRpm: number;
  magazineSize: number;
  reserveMax: number;
  reloadTimeSec: number;
  moveSpeedMultiplier: number;
  baseSpread: number;
  moveSpreadPenalty: number;
  jumpSpreadPenalty: number;
  recoilPerShot: number;
  recoilPattern: Array<{ x: number; y: number }>;
  range: number;
  fireMode: FireMode;
  hasScope?: boolean;
  hasSilencerToggle?: boolean;
  hasBurstToggle?: boolean;
}

export interface WeaponInstance {
  id: WeaponId;
  ammoInMag: number;
  ammoReserve: number;
  silenced?: boolean;
  burstMode?: boolean;
}

export interface PlayerInputState {
  forward: number; // -1..1
  strafe: number;  // -1..1
  jump: boolean;
  crouch: boolean;
  walk: boolean;
  fire: boolean;
  altFire: boolean;
  reload: boolean;
  use: boolean; // E key (defuse)
  yaw: number;
  pitch: number;
}

export interface ActorState {
  id: string;
  name: string;
  team: Team;
  isPlayer: boolean;
  alive: boolean;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  money: number;
  kills: number;
  deaths: number;
  assists: number;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  crouching: boolean;
  grounded: boolean;
  activeSlot: WeaponSlot;
  previousSlot: WeaponSlot;
  weapons: Partial<Record<WeaponSlot, WeaponInstance>>;
  reloadingUntil: number;
  nextFireAt: number;
  scopeLevel: 0 | 1 | 2;
  flashBlindUntil: number;
  recoilShots: number;
  lastShotAt: number;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weaponId: WeaponId;
  headshot: boolean;
  timestamp: number;
}

export interface BombState {
  carrierId: string | null;
  droppedPosition: Vec3 | null;
  planted: boolean;
  site: 'A' | 'B' | null;
  position: Vec3 | null;
  plantedAt: number;
  fuseTimeSec: number;
  remainingSec: number;
  defusingActorId: string | null;
  defuseProgress: number; // 0..1
  plantingActorId: string | null;
  plantProgress: number; // 0..1
}

export interface MatchSettings {
  playerTeam: Team;
  botsPerTeam: number; // default 5 (1 player + 4 allies vs 5 enemies, or adjustable 1..5)
  difficulty: BotDifficulty;
  maxRounds: number; // e.g. 16 (first to 9 or MR15)
  freezeTimeSec: number;
  roundTimeSec: number;
  bombFuseSec: number;
}

export interface MatchStateSnapshot {
  phase: RoundPhase;
  roundNumber: number;
  phaseTimeRemainingSec: number;
  ctScore: number;
  tScore: number;
  ctLossStreak: number;
  tLossStreak: number;
  buyMenuOpen: boolean;
  scoreboardOpen: boolean;
  pauseMenuOpen: boolean;
  winnerTeam: Team | null;
  roundEndReason: string | null;
  bomb: BombState;
  actors: ActorState[];
  killFeed: KillFeedEntry[];
  radioBanner: { text: string; until: number } | null;
  hitMarkerUntil: number;
  hitMarkerHeadshot: boolean;
  damageIndicatorAngle: number | null;
  damageIndicatorUntil: number;
  currentSpread: number;
  settings: MatchSettings;
}

export type SoundEventType =
  | 'shoot_usp'
  | 'shoot_usp_silenced'
  | 'shoot_glock'
  | 'shoot_deagle'
  | 'shoot_mp5'
  | 'shoot_ak47'
  | 'shoot_m4a1'
  | 'shoot_m4a1_silenced'
  | 'shoot_awp'
  | 'knife_slash'
  | 'reload'
  | 'weapon_draw'
  | 'dryfire'
  | 'scope'
  | 'footstep_sand'
  | 'footstep_stone'
  | 'footstep_wood'
  | 'hit_flesh'
  | 'hit_headshot'
  | 'bomb_beep'
  | 'bomb_plant'
  | 'bomb_defuse_start'
  | 'bomb_defused'
  | 'bomb_explode'
  | 'grenade_explode'
  | 'flash_ring'
  | 'smoke_hiss'
  | 'buy_item'
  | 'radio_fire_in_the_hole'
  | 'radio_bomb_planted'
  | 'radio_ct_win'
  | 'radio_t_win'
  | 'radio_bomb_defused';

export interface SoundEvent {
  type: SoundEventType;
  position?: Vec3;
  volume?: number;
  distance?: number;
}

export interface ImpactEffect {
  position: Vec3;
  normal: Vec3;
  kind: 'wall' | 'blood' | 'headshot' | 'muzzle' | 'tracer' | 'explosion' | 'smoke' | 'flash';
  from?: Vec3;
  actorId?: string;
}

export interface GrenadeProjectile {
  id: string;
  kind: 'hegrenade' | 'flashbang' | 'smokegrenade';
  ownerId: string;
  ownerTeam: Team;
  position: Vec3;
  velocity: Vec3;
  detonateAt: number;
  detonated: boolean;
}

export interface SmokeCloud {
  id: string;
  position: Vec3;
  radius: number;
  expiresAt: number;
}

export interface RaycastHit {
  hit: boolean;
  distance: number;
  point: Vec3;
  normal: Vec3;
  colliderId?: string;
  actorId?: string;
  hitbox?: HitboxZone;
  penetrated?: boolean;
  penetrationScale?: number;
  wallEntryPoint?: Vec3;
  wallColliderId?: string;
}
