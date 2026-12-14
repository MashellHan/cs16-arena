import {
  ActorState,
  BotDifficulty,
  GrenadeProjectile,
  ImpactEffect,
  MapDefinition,
  MatchSettings,
  MatchStateSnapshot,
  PlayerInputState,
  RaycastHit,
  SmokeCloud,
  SoundEvent,
  Team,
  Vec3,
  WeaponId,
  WeaponSlot,
} from './types';

export interface EngineRenderCallbacks {
  onSound?: (event: SoundEvent) => void;
  onImpact?: (effect: ImpactEffect) => void;
}

export interface PhysicsEnginePort {
  getMap(): MapDefinition;
  stepActorMovement(actor: ActorState, input: PlayerInputState, dt: number): void;
  raycastWorldAndActors(
    origin: Vec3,
    direction: Vec3,
    maxDist: number,
    ignoreActorId: string,
    actors: ActorState[]
  ): RaycastHit;
  hasLineOfSight(from: Vec3, to: Vec3, smokes?: SmokeCloud[]): boolean;
  stepGrenades(
    grenades: GrenadeProjectile[],
    dt: number,
    nowSec: number
  ): Array<{ grenade: GrenadeProjectile; event: 'detonate' }>;
}

export interface AudioPort {
  unlock(): Promise<void>;
  play(event: SoundEvent, listenerPos?: Vec3, listenerYaw?: number): void;
  setMasterVolume(volume: number): void;
  dispose(): void;
}

export interface GameplayPort {
  getSnapshot(): MatchStateSnapshot;
  startMatch(settings: Partial<MatchSettings>): void;
  restartMatch(): void;
  updateSettings(partial: Partial<MatchSettings>): void;
  setDifficulty(diff: BotDifficulty): void;
  setPlayerTeam(team: Team): void;
  selectSlot(slot: WeaponSlot): void;
  quickSwitchSlot(): void;
  cycleSlot(delta: number): void;
  toggleBuyMenu(open?: boolean): void;
  setScoreboardOpen(open: boolean): void;
  setPauseMenuOpen(open: boolean): void;
  buyWeapon(weaponId: WeaponId): { ok: boolean; reason?: string };
  buyEquipment(item: 'kevlar' | 'kevlarHelmet' | 'defuseKit' | 'ammo'): {
    ok: boolean;
    reason?: string;
  };
  tick(
    dt: number,
    playerInput: PlayerInputState,
    callbacks: {
      onSound: (ev: SoundEvent) => void;
      onImpact: (fx: ImpactEffect) => void;
      onRecoilKick: (pitchDelta: number, yawDelta: number) => void;
    }
  ): void;
  getGrenades(): GrenadeProjectile[];
  getSmokeClouds(): SmokeCloud[];
}

export interface AssetPackManifest {
  id: string;
  name: string;
  version: string;
  baseUrl?: string;
  textures?: Partial<Record<string, string>>;
  sounds?: Partial<Record<string, string>>;
  xash3dCompatible?: boolean;
}

export interface EngineAssetPackHook {
  registerAssetPack(manifest: AssetPackManifest): Promise<void>;
  getActiveAssetPack(): AssetPackManifest | null;
}

export interface HudPort {
  mount(container: HTMLElement): void;
  render(snapshot: MatchStateSnapshot, player: ActorState | undefined, nowSec: number): void;
  dispose(): void;
}
