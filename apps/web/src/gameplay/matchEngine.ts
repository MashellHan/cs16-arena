import {
  ActorState,
  BotDifficulty,
  BUY_EQUIPMENT_PRICES,
  ECONOMY_RULES,
  GameplayPort,
  GrenadeProjectile,
  ImpactEffect,
  MatchSettings,
  MatchStateSnapshot,
  PhysicsEnginePort,
  PlayerInputState,
  SmokeCloud,
  SoundEvent,
  SoundEventType,
  Team,
  Vec3,
  WEAPON_SPECS,
  WeaponId,
  WeaponSlot,
} from '@cs16/shared';
import { BotBrainManager } from './botAi';
import {
  applySpreadToDirection,
  calculateBulletDamage,
  computeActorSpread,
  createWeaponInstance,
  getLookDirection,
  normalizeAngle,
} from './combat';

type GrenadeKind = 'hegrenade' | 'flashbang' | 'smokegrenade';

const GRENADE_ORDER: GrenadeKind[] = ['hegrenade', 'flashbang', 'smokegrenade'];
const GRENADE_MAX_COUNTS: Record<GrenadeKind, number> = {
  hegrenade: 1,
  flashbang: 2,
  smokegrenade: 1,
};

export class MatchEngine implements GameplayPort {
  private settings: MatchSettings = {
    playerTeam: 'CT',
    botsPerTeam: 5,
    difficulty: 'normal',
    maxRounds: 16,
    freezeTimeSec: 4,
    roundTimeSec: 115,
    bombFuseSec: 40,
  };

  private snapshot: MatchStateSnapshot;
  private grenades: GrenadeProjectile[] = [];
  private smokes: SmokeCloud[] = [];
  private nowSec = 0;

  private botBrain = new BotBrainManager();
  private botUseIntent = new Set<string>();
  private botPlantIntent = new Set<string>();
  private grenadeBags = new Map<string, Partial<Record<GrenadeKind, number>>>();
  private prevFireState = new Map<string, boolean>();
  private reloadSlotMap = new Map<string, WeaponSlot>();
  private nextFootstepAt = new Map<string, number>();
  private nextBombBeepAt = 0;
  private nextPlantSoundAt = 0;
  private idCounter = 0;

  constructor(private physics: PhysicsEnginePort) {
    this.snapshot = this.createEmptySnapshot();
    this.spawnMatchActors();
  }

  private nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}_${this.idCounter}`;
  }

  private createEmptySnapshot(): MatchStateSnapshot {
    return {
      phase: 'LOBBY',
      roundNumber: 1,
      phaseTimeRemainingSec: 0,
      ctScore: 0,
      tScore: 0,
      ctLossStreak: 0,
      tLossStreak: 0,
      buyMenuOpen: false,
      scoreboardOpen: false,
      pauseMenuOpen: false,
      winnerTeam: null,
      roundEndReason: null,
      bomb: {
        carrierId: null,
        droppedPosition: null,
        planted: false,
        site: null,
        position: null,
        plantedAt: 0,
        fuseTimeSec: this.settings.bombFuseSec,
        remainingSec: this.settings.bombFuseSec,
        defusingActorId: null,
        defuseProgress: 0,
        plantingActorId: null,
        plantProgress: 0,
      },
      actors: [],
      killFeed: [],
      radioBanner: null,
      hitMarkerUntil: 0,
      hitMarkerHeadshot: false,
      damageIndicatorAngle: null,
      damageIndicatorUntil: 0,
      currentSpread: 0.005,
      settings: { ...this.settings },
    };
  }

  private createFreshActor(team: Team, idx: number, isPlayer: boolean): ActorState {
    const map = this.physics.getMap();
    const spawns = map.spawns.filter((s) => s.team === team);
    const sp = spawns[idx % spawns.length];
    const pistol: WeaponId = team === 'CT' ? 'usp' : 'glock';
    const id = isPlayer ? 'player' : `${team.toLowerCase()}_bot_${idx}`;

    return {
      id,
      name: isPlayer ? 'Player' : `${team} Bot ${idx}`,
      team,
      isPlayer,
      alive: true,
      hp: 100,
      armor: 0,
      hasHelmet: false,
      hasDefuseKit: false,
      money: ECONOMY_RULES.startMoney,
      kills: 0,
      deaths: 0,
      assists: 0,
      position: { ...sp.position },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: sp.yaw,
      pitch: 0,
      crouching: false,
      grounded: true,
      activeSlot: 2,
      previousSlot: 3,
      weapons: {
        2: createWeaponInstance(pistol),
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

  private spawnMatchActors(): void {
    const actors: ActorState[] = [];
    const total = Math.max(1, Math.min(5, this.settings.botsPerTeam));
    const pTeam = this.settings.playerTeam;
    const otherTeam: Team = pTeam === 'CT' ? 'T' : 'CT';

    this.grenadeBags.clear();
    this.prevFireState.clear();
    this.reloadSlotMap.clear();
    this.nextFootstepAt.clear();
    this.botUseIntent.clear();
    this.botPlantIntent.clear();

    actors.push(this.createFreshActor(pTeam, 0, true));
    for (let i = 1; i < total; i++) {
      actors.push(this.createFreshActor(pTeam, i, false));
    }
    for (let i = 0; i < total; i++) {
      actors.push(this.createFreshActor(otherTeam, i, false));
    }

    this.snapshot.actors = actors;
    this.assignC4ToRandomT();
    this.botBrain.resetForRound(this.snapshot.roundNumber, this.snapshot.actors, this.physics.getMap());
  }

  private assignC4ToRandomT(): void {
    for (const a of this.snapshot.actors) {
      delete a.weapons[4];
      if (a.activeSlot === 4) {
        a.activeSlot = a.weapons[1] ? 1 : a.weapons[2] ? 2 : 3;
      }
      if (a.previousSlot === 4 || a.previousSlot === a.activeSlot) {
        a.previousSlot = a.activeSlot === 1 ? (a.weapons[2] ? 2 : 3) : 3;
      }
    }
    const aliveTs = this.snapshot.actors.filter((a) => a.team === 'T' && a.alive);
    if (aliveTs.length === 0) {
      this.snapshot.bomb.carrierId = null;
      return;
    }
    // Random T carrier (if multiple Ts, any T including player can receive C4)
    const carrier = aliveTs[Math.floor(Math.random() * aliveTs.length)];
    carrier.weapons[4] = createWeaponInstance('c4');
    this.snapshot.bomb.carrierId = carrier.id;
  }

  getSnapshot(): MatchStateSnapshot {
    return this.snapshot;
  }

  private sanitizeSettings(base: MatchSettings, partial: Partial<MatchSettings>): MatchSettings {
    const clampNum = (val: number | undefined, min: number, max: number, fallback: number): number =>
      val !== undefined && Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : fallback;
    const clampInt = (val: number | undefined, min: number, max: number, fallback: number): number =>
      Math.round(clampNum(val, min, max, fallback));

    return {
      playerTeam: partial.playerTeam === 'CT' || partial.playerTeam === 'T' ? partial.playerTeam : base.playerTeam,
      difficulty:
        partial.difficulty === 'easy' || partial.difficulty === 'normal' || partial.difficulty === 'hard'
          ? partial.difficulty
          : base.difficulty,
      botsPerTeam: clampInt(partial.botsPerTeam, 1, 5, base.botsPerTeam),
      maxRounds: clampInt(partial.maxRounds, 1, 30, base.maxRounds),
      freezeTimeSec: clampNum(partial.freezeTimeSec, 0, 30, base.freezeTimeSec),
      roundTimeSec: clampNum(partial.roundTimeSec, 5, 300, base.roundTimeSec),
      bombFuseSec: clampNum(partial.bombFuseSec, 1, 120, base.bombFuseSec),
    };
  }

  startMatch(partial: Partial<MatchSettings>): void {
    this.nowSec = 0;
    this.nextBombBeepAt = 0;
    this.nextPlantSoundAt = 0;
    this.settings = this.sanitizeSettings(this.settings, partial);
    this.grenades = [];
    this.smokes = [];
    this.snapshot = this.createEmptySnapshot();
    this.spawnMatchActors();
    this.snapshot.phase = 'FREEZE';
    this.snapshot.phaseTimeRemainingSec = this.settings.freezeTimeSec;
    this.snapshot.radioBanner = { text: 'Freeze Time — Press [B] to Buy', until: this.nowSec + 3.2 };
  }

  restartMatch(): void {
    this.startMatch(this.settings);
  }

  updateSettings(partial: Partial<MatchSettings>): void {
    const prevCount = this.settings.botsPerTeam;
    this.settings = this.sanitizeSettings(this.settings, partial);
    this.snapshot.settings = { ...this.settings };
    if (
      partial.botsPerTeam !== undefined &&
      this.settings.botsPerTeam !== prevCount &&
      this.snapshot.phase !== 'LOBBY'
    ) {
      this.reconcileBotCounts();
    }
  }

  private reconcileBotCounts(): void {
    const target = Math.max(1, Math.min(5, this.settings.botsPerTeam));
    const map = this.physics.getMap();
    const teams: Team[] = ['CT', 'T'];

    for (const team of teams) {
      const members = this.snapshot.actors.filter((a) => a.team === team);
      if (members.length > target) {
        // Remove excess non-player bots from the end
        let toRemove = members.length - target;
        for (let i = this.snapshot.actors.length - 1; i >= 0 && toRemove > 0; i--) {
          const a = this.snapshot.actors[i];
          if (a.team === team && !a.isPlayer) {
            if (this.snapshot.bomb.carrierId === a.id) {
              this.snapshot.bomb.carrierId = null;
              if (
                (this.snapshot.phase === 'LIVE' || this.snapshot.phase === 'BOMB_PLANTED') &&
                !this.snapshot.bomb.planted &&
                a.alive
              ) {
                this.snapshot.bomb.droppedPosition = { ...a.position };
              }
            }
            if (this.snapshot.bomb.plantingActorId === a.id) {
              this.snapshot.bomb.plantingActorId = null;
              this.snapshot.bomb.plantProgress = 0;
            }
            if (this.snapshot.bomb.defusingActorId === a.id) {
              this.snapshot.bomb.defusingActorId = null;
              this.snapshot.bomb.defuseProgress = 0;
            }
            this.grenadeBags.delete(a.id);
            this.prevFireState.delete(a.id);
            this.reloadSlotMap.delete(a.id);
            this.nextFootstepAt.delete(a.id);
            this.botUseIntent.delete(a.id);
            this.botPlantIntent.delete(a.id);
            this.snapshot.actors.splice(i, 1);
            toRemove--;
          }
        }
      } else if (members.length < target) {
        const startIdx = members.length;
        for (let idx = startIdx; idx < target; idx++) {
          const bot = this.createFreshActor(team, idx, false);
          if (this.snapshot.phase === 'LIVE' || this.snapshot.phase === 'BOMB_PLANTED') {
            bot.alive = false;
            bot.hp = 0;
          }
          this.snapshot.actors.push(bot);
        }
      }
    }

    if (
      this.snapshot.phase === 'FREEZE' &&
      !this.snapshot.bomb.planted &&
      !this.snapshot.bomb.carrierId
    ) {
      this.assignC4ToRandomT();
    }
    this.botBrain.resetForRound(this.snapshot.roundNumber, this.snapshot.actors, map);
  }

  setDifficulty(diff: BotDifficulty): void {
    this.updateSettings({ difficulty: diff });
  }

  setPlayerTeam(team: Team): void {
    this.startMatch({ playerTeam: team });
  }

  private getPlayer(): ActorState | undefined {
    return this.snapshot.actors.find((a) => a.isPlayer);
  }

  selectSlot(slot: WeaponSlot): void {
    const p = this.getPlayer();
    if (!p || !p.alive) return;
    this.selectSlotForActor(p, slot, true);
  }

  private selectSlotForActor(actor: ActorState, slot: WeaponSlot, cycleGrenades = false): void {
    if (!actor.alive) return;

    // Cycle grenade types when pressing 5 while already on slot 5
    if (slot === 5 && actor.activeSlot === 5 && cycleGrenades) {
      const bag = this.grenadeBags.get(actor.id);
      if (bag) {
        const owned = GRENADE_ORDER.filter((k) => (bag[k] ?? 0) > 0);
        if (owned.length > 1 && actor.weapons[5]) {
          const curIdx = owned.indexOf(actor.weapons[5].id as GrenadeKind);
          const nextKind = owned[(curIdx + 1) % owned.length];
          actor.weapons[5] = {
            id: nextKind,
            ammoInMag: bag[nextKind] ?? 1,
            ammoReserve: 0,
          };
          actor.reloadingUntil = 0;
          this.reloadSlotMap.delete(actor.id);
        }
      }
      return;
    }

    if (!actor.weapons[slot] || actor.activeSlot === slot) return;
    actor.previousSlot = actor.activeSlot;
    actor.activeSlot = slot;
    actor.scopeLevel = 0;
    actor.reloadingUntil = 0;
    this.reloadSlotMap.delete(actor.id);
  }

  quickSwitchSlot(): void {
    const p = this.getPlayer();
    if (!p || !p.alive) return;
    if (p.weapons[p.previousSlot]) {
      const prev = p.activeSlot;
      p.activeSlot = p.previousSlot;
      p.previousSlot = prev;
      p.scopeLevel = 0;
      p.reloadingUntil = 0;
      this.reloadSlotMap.delete(p.id);
    }
  }

  cycleSlot(delta: number): void {
    const p = this.getPlayer();
    if (!p || !p.alive) return;
    const slots = ([1, 2, 3, 4, 5] as WeaponSlot[]).filter((s) => Boolean(p.weapons[s]));
    if (slots.length <= 1) return;
    const idx = slots.indexOf(p.activeSlot);
    const next = slots[(idx + delta + slots.length) % slots.length];
    this.selectSlotForActor(p, next, false);
  }

  toggleBuyMenu(open?: boolean): void {
    if (this.snapshot.phase === 'LOBBY' || this.snapshot.phase === 'MATCH_END') return;
    this.snapshot.buyMenuOpen = open ?? !this.snapshot.buyMenuOpen;
  }

  setScoreboardOpen(open: boolean): void {
    this.snapshot.scoreboardOpen = open;
  }

  setPauseMenuOpen(open: boolean): void {
    if (open && (this.snapshot.phase === 'LOBBY' || this.snapshot.phase === 'MATCH_END')) {
      return;
    }
    this.snapshot.pauseMenuOpen = open;
  }

  buyWeapon(weaponId: WeaponId): { ok: boolean; reason?: string } {
    const p = this.getPlayer();
    if (!p) return { ok: false, reason: 'No player' };
    return this.buyWeaponForActor(p, weaponId, true);
  }

  private buyWeaponForActor(
    actor: ActorState,
    weaponId: WeaponId,
    switchToWeapon: boolean
  ): { ok: boolean; reason?: string } {
    if (!actor.alive) return { ok: false, reason: 'Dead' };
    if (
      this.snapshot.phase === 'LOBBY' ||
      this.snapshot.phase === 'MATCH_END' ||
      this.snapshot.phase === 'ROUND_END'
    ) {
      return { ok: false, reason: 'Not in round' };
    }
    const spec = WEAPON_SPECS[weaponId];
    if (spec.id === 'knife' || spec.id === 'c4') {
      return { ok: false, reason: 'Not purchasable' };
    }
    if (spec.teamRestriction !== 'BOTH' && spec.teamRestriction !== actor.team) {
      return { ok: false, reason: 'Wrong team' };
    }
    if (spec.slot !== 5) {
      const existing = actor.weapons[spec.slot];
      if (
        existing &&
        existing.id === weaponId &&
        existing.ammoInMag >= spec.magazineSize &&
        existing.ammoReserve >= spec.reserveMax
      ) {
        return { ok: false, reason: 'Already owned' };
      }
    }
    if (actor.money < spec.price) {
      return { ok: false, reason: 'Not enough money' };
    }

    if (spec.slot === 5) {
      const kind = weaponId as GrenadeKind;
      let bag = this.grenadeBags.get(actor.id);
      if (!bag) {
        bag = {};
        this.grenadeBags.set(actor.id, bag);
      }
      const curCount = bag[kind] ?? 0;
      if (curCount >= GRENADE_MAX_COUNTS[kind]) {
        return { ok: false, reason: 'Max carried' };
      }
      actor.money -= spec.price;
      bag[kind] = curCount + 1;
      actor.weapons[5] = {
        id: kind,
        ammoInMag: bag[kind] ?? 1,
        ammoReserve: 0,
      };
      return { ok: true };
    }

    actor.money -= spec.price;
    actor.weapons[spec.slot] = createWeaponInstance(weaponId);
    if (switchToWeapon) {
      if (actor.activeSlot !== spec.slot) {
        actor.previousSlot = actor.activeSlot;
      }
      actor.activeSlot = spec.slot;
      actor.scopeLevel = 0;
      actor.reloadingUntil = 0;
      this.reloadSlotMap.delete(actor.id);
    }
    return { ok: true };
  }

  buyEquipment(
    item: 'kevlar' | 'kevlarHelmet' | 'defuseKit' | 'ammo'
  ): { ok: boolean; reason?: string } {
    const p = this.getPlayer();
    if (!p) return { ok: false, reason: 'No player' };
    return this.buyEquipmentForActor(p, item);
  }

  private buyEquipmentForActor(
    actor: ActorState,
    item: 'kevlar' | 'kevlarHelmet' | 'defuseKit' | 'ammo'
  ): { ok: boolean; reason?: string } {
    if (!actor.alive) return { ok: false, reason: 'Dead' };
    if (
      this.snapshot.phase === 'LOBBY' ||
      this.snapshot.phase === 'MATCH_END' ||
      this.snapshot.phase === 'ROUND_END'
    ) {
      return { ok: false, reason: 'Not in round' };
    }
    if (item === 'kevlar') {
      if (actor.armor >= 100) return { ok: false, reason: 'Armor full' };
      if (actor.money < BUY_EQUIPMENT_PRICES.kevlar) {
        return { ok: false, reason: 'Not enough money' };
      }
      actor.money -= BUY_EQUIPMENT_PRICES.kevlar;
      actor.armor = 100;
      return { ok: true };
    }
    if (item === 'kevlarHelmet') {
      if (actor.armor >= 100 && actor.hasHelmet) return { ok: false, reason: 'Already owned' };
      const price =
        actor.armor >= 100
          ? 350
          : actor.hasHelmet
            ? BUY_EQUIPMENT_PRICES.kevlar
            : BUY_EQUIPMENT_PRICES.kevlarHelmet;
      if (actor.money < price) return { ok: false, reason: 'Not enough money' };
      actor.money -= price;
      actor.armor = 100;
      actor.hasHelmet = true;
      return { ok: true };
    }
    if (item === 'defuseKit') {
      if (actor.team !== 'CT') return { ok: false, reason: 'CT only' };
      if (actor.hasDefuseKit) return { ok: false, reason: 'Already owned' };
      if (actor.money < BUY_EQUIPMENT_PRICES.defuseKit) {
        return { ok: false, reason: 'Not enough money' };
      }
      actor.money -= BUY_EQUIPMENT_PRICES.defuseKit;
      actor.hasDefuseKit = true;
      return { ok: true };
    }

    let refilled = false;
    for (const slot of [1, 2] as WeaponSlot[]) {
      const w = actor.weapons[slot];
      if (w) {
        const maxReserve = WEAPON_SPECS[w.id].reserveMax;
        if (w.ammoReserve < maxReserve) {
          w.ammoReserve = maxReserve;
          refilled = true;
        }
      }
    }
    return refilled ? { ok: true } : { ok: false, reason: 'Ammo full' };
  }

  tick(
    dt: number,
    playerInput: PlayerInputState,
    callbacks: {
      onSound: (ev: SoundEvent) => void;
      onImpact: (fx: ImpactEffect) => void;
      onRecoilKick: (pitchDelta: number, yawDelta: number) => void;
    }
  ): void {
    if (!Number.isFinite(dt) || dt <= 0) {
      return;
    }

    this.nowSec += dt;

    // Clean expired smokes & detonated grenades
    this.smokes = this.smokes.filter((s) => this.nowSec < s.expiresAt);
    this.grenades = this.grenades.filter((g) => !g.detonated);

    // Clear expired radio banner
    if (this.snapshot.radioBanner && this.nowSec >= this.snapshot.radioBanner.until) {
      this.snapshot.radioBanner = null;
    }

    const phase = this.snapshot.phase;
    if (phase === 'LOBBY' || phase === 'MATCH_END') {
      return;
    }

    // 1. FREEZE PHASE
    if (phase === 'FREEZE') {
      this.botBrain.runFreezeBuy({
        phase,
        roundNumber: this.snapshot.roundNumber,
        difficulty: this.settings.difficulty,
        nowSec: this.nowSec,
        dt,
        actors: this.snapshot.actors,
        bomb: this.snapshot.bomb,
        smokes: this.smokes,
        physics: this.physics,
        map: this.physics.getMap(),
        buyCallbacks: {
          buyWeaponForActor: (actor, id) => this.buyWeaponForActor(actor, id, false).ok,
          buyEquipmentForActor: (actor, item) => this.buyEquipmentForActor(actor, item).ok,
          selectSlotForActor: (actor, slot) => this.selectSlotForActor(actor, slot, false),
        },
      });

      // Allow player to look around in freeze time while menus are closed
      const player = this.getPlayer();
      if (player && player.alive && !this.snapshot.buyMenuOpen && !this.snapshot.pauseMenuOpen) {
        player.yaw = playerInput.yaw;
        player.pitch = playerInput.pitch;
      }

      this.snapshot.phaseTimeRemainingSec = Math.max(
        0,
        this.snapshot.phaseTimeRemainingSec - dt
      );
      if (this.snapshot.phaseTimeRemainingSec <= 0) {
        this.snapshot.phase = 'LIVE';
        this.snapshot.phaseTimeRemainingSec = this.settings.roundTimeSec;
        this.snapshot.radioBanner = { text: 'GO! GO! GO!', until: this.nowSec + 1.8 };
      }
      return;
    }

    // 2. Step grenades & detonations
    const detonateEvents = this.physics.stepGrenades(this.grenades, dt, this.nowSec);
    for (const ev of detonateEvents) {
      this.handleGrenadeDetonation(ev.grenade, callbacks);
    }

    // 3. Process Player & Bot Actions
    const botCtx = {
      phase: this.snapshot.phase,
      roundNumber: this.snapshot.roundNumber,
      difficulty: this.settings.difficulty,
      nowSec: this.nowSec,
      dt,
      actors: this.snapshot.actors,
      bomb: this.snapshot.bomb,
      smokes: this.smokes,
      physics: this.physics,
      map: this.physics.getMap(),
      buyCallbacks: {
        buyWeaponForActor: (actor: ActorState, id: WeaponId) =>
          this.buyWeaponForActor(actor, id, false).ok,
        buyEquipmentForActor: (
          actor: ActorState,
          item: 'kevlar' | 'kevlarHelmet' | 'defuseKit'
        ) => this.buyEquipmentForActor(actor, item).ok,
        selectSlotForActor: (actor: ActorState, slot: WeaponSlot) =>
          this.selectSlotForActor(actor, slot, false),
      },
    };

    const player = this.getPlayer();
    const playerBlocked = this.snapshot.buyMenuOpen || this.snapshot.pauseMenuOpen;

    this.botUseIntent.clear();
    this.botPlantIntent.clear();
    for (const actor of this.snapshot.actors) {
      if (!actor.alive) continue;

      const input = actor.isPlayer
        ? playerBlocked
          ? {
              forward: 0,
              strafe: 0,
              jump: false,
              crouch: false,
              walk: false,
              fire: false,
              altFire: false,
              reload: false,
              use: false,
              yaw: actor.yaw,
              pitch: actor.pitch,
            }
          : playerInput
        : this.botBrain.decideBotInput(actor, botCtx);

      if (!actor.isPlayer) {
        if (input.use && !input.fire) {
          this.botUseIntent.add(actor.id);
        }
        if (input.fire && actor.activeSlot === 4) {
          this.botPlantIntent.add(actor.id);
        }
      }

      this.stepActorFrame(actor, input, dt, callbacks);
    }

    // Update HUD spread preview for player
    if (player && player.alive) {
      const w = player.weapons[player.activeSlot];
      this.snapshot.currentSpread = w ? computeActorSpread(player, w) : 0;
    } else {
      this.snapshot.currentSpread = 0;
    }

    // 4. Dropped C4 pickup, Planting, Defusing
    this.handleBombLifecycle(playerInput, playerBlocked, dt, callbacks);

    // 5. Phase timers & win condition evaluation
    this.snapshot.phaseTimeRemainingSec = Math.max(
      0,
      this.snapshot.phaseTimeRemainingSec - dt
    );

    if (this.snapshot.phase === 'LIVE') {
      this.evaluateLiveWinConditions(callbacks);
    } else if (this.snapshot.phase === 'BOMB_PLANTED') {
      this.snapshot.bomb.remainingSec = this.snapshot.phaseTimeRemainingSec;

      if (this.nowSec >= this.nextBombBeepAt && this.snapshot.bomb.position) {
        callbacks.onSound({
          type: 'bomb_beep',
          position: this.snapshot.bomb.position,
          volume: 0.7,
        });
        const ratio = Math.max(
          0,
          this.snapshot.bomb.remainingSec / Math.max(1, this.snapshot.bomb.fuseTimeSec)
        );
        const interval = Math.max(0.14, 0.14 + ratio * 0.86);
        this.nextBombBeepAt = this.nowSec + interval;
      }

      this.evaluatePlantedWinConditions(callbacks);
    } else if (this.snapshot.phase === 'ROUND_END') {
      if (this.snapshot.phaseTimeRemainingSec <= 0) {
        this.advanceAfterRoundEnd();
      }
    }
  }

  private stepActorFrame(
    actor: ActorState,
    input: PlayerInputState,
    dt: number,
    callbacks: {
      onSound: (ev: SoundEvent) => void;
      onImpact: (fx: ImpactEffect) => void;
      onRecoilKick: (pitchDelta: number, yawDelta: number) => void;
    }
  ): void {
    const active = actor.weapons[actor.activeSlot];
    const spec = active ? WEAPON_SPECS[active.id] : WEAPON_SPECS.knife;

    // Scope slowdown & plant/defuse movement freeze (PhysicsEngine already applies weapon moveSpeedMultiplier)
    const isBombAction =
      this.snapshot.bomb.plantingActorId === actor.id ||
      this.snapshot.bomb.defusingActorId === actor.id;
    let speedScale = 1.0;
    if (actor.scopeLevel > 0) speedScale = 0.65;
    if (isBombAction) {
      speedScale = 0;
    }

    const scaledInput: PlayerInputState = {
      ...input,
      forward: input.forward * speedScale,
      strafe: input.strafe * speedScale,
    };

    this.physics.stepActorMovement(actor, scaledInput, dt);

    // Footsteps
    const horizSpeed = Math.hypot(actor.velocity.x, actor.velocity.z);
    if (actor.grounded && !actor.crouching && !input.walk && horizSpeed > 4.6) {
      const nextStep = this.nextFootstepAt.get(actor.id) ?? 0;
      if (this.nowSec >= nextStep) {
        callbacks.onSound({
          type: 'footstep_sand',
          position: actor.position,
          volume: actor.isPlayer ? 0.35 : 0.25,
        });
        this.nextFootstepAt.set(actor.id, this.nowSec + 0.38);
      }
    }

    // Recoil recovery
    if (this.nowSec - actor.lastShotAt > 0.13 && actor.recoilShots > 0) {
      actor.recoilShots = Math.max(0, actor.recoilShots - dt * 11);
    }

    // Complete pending reload
    if (actor.reloadingUntil > 0 && this.nowSec >= actor.reloadingUntil) {
      const reloadSlot = this.reloadSlotMap.get(actor.id);
      if (reloadSlot !== undefined && reloadSlot === actor.activeSlot && active) {
        const wSpec = WEAPON_SPECS[active.id];
        const needed = Math.max(0, wSpec.magazineSize - active.ammoInMag);
        const transfer = Math.min(needed, active.ammoReserve);
        active.ammoInMag += transfer;
        active.ammoReserve -= transfer;
      }
      actor.reloadingUntil = 0;
      this.reloadSlotMap.delete(actor.id);
    }

    if (!active) {
      this.prevFireState.set(actor.id, input.fire);
      return;
    }

    // Alt-fire (Scope / Silencer / Burst toggle) — suppressed while actively planting/defusing C4
    if (input.altFire && actor.reloadingUntil === 0 && !isBombAction) {
      if (spec.hasScope) {
        actor.scopeLevel = ((actor.scopeLevel + 1) % 3) as 0 | 1 | 2;
        callbacks.onSound({ type: 'scope', position: actor.position, volume: 0.45 });
      } else if (spec.hasSilencerToggle) {
        active.silenced = !active.silenced;
        callbacks.onSound({ type: 'reload', position: actor.position, volume: 0.35 });
      } else if (spec.hasBurstToggle) {
        active.burstMode = !active.burstMode;
        callbacks.onSound({ type: 'scope', position: actor.position, volume: 0.35 });
      }
    }

    // Manual Reload — suppressed while actively planting/defusing C4
    if (
      input.reload &&
      !isBombAction &&
      actor.reloadingUntil === 0 &&
      spec.magazineSize > 0 &&
      active.ammoInMag < spec.magazineSize &&
      active.ammoReserve > 0
    ) {
      this.startReload(actor, spec.reloadTimeSec, callbacks);
    }

    // Firing (C4 planting is handled separately in handleBombLifecycle)
    const wasFiring = this.prevFireState.get(actor.id) ?? false;
    this.prevFireState.set(actor.id, input.fire);

    if (active.id === 'c4') return;

    const triggerAllowed =
      spec.fireMode === 'semi' || spec.fireMode === 'utility'
        ? input.fire && !wasFiring
        : input.fire;

    if (triggerAllowed && actor.reloadingUntil === 0 && this.nowSec >= actor.nextFireAt) {
      if (spec.fireMode === 'utility') {
        this.throwGrenade(actor, active.id as GrenadeKind, callbacks);
        return;
      }

      if (spec.magazineSize > 0 && active.ammoInMag <= 0) {
        if (active.ammoReserve > 0) {
          this.startReload(actor, spec.reloadTimeSec, callbacks);
        } else {
          actor.nextFireAt = this.nowSec + 0.3;
          callbacks.onSound({ type: 'dryfire', position: actor.position, volume: 0.4 });
        }
        return;
      }

      this.fireWeapon(actor, active, spec, callbacks);
    }
  }

  private startReload(
    actor: ActorState,
    reloadTimeSec: number,
    callbacks: { onSound: (ev: SoundEvent) => void }
  ): void {
    actor.scopeLevel = 0;
    actor.reloadingUntil = this.nowSec + reloadTimeSec;
    this.reloadSlotMap.set(actor.id, actor.activeSlot);
    callbacks.onSound({ type: 'reload', position: actor.position, volume: 0.45 });
  }

  private fireWeapon(
    actor: ActorState,
    weapon: NonNullable<ActorState['weapons'][WeaponSlot]>,
    spec: (typeof WEAPON_SPECS)[WeaponId],
    callbacks: {
      onSound: (ev: SoundEvent) => void;
      onImpact: (fx: ImpactEffect) => void;
      onRecoilKick: (pitchDelta: number, yawDelta: number) => void;
    }
  ): void {
    const isBurst = weapon.id === 'glock' && weapon.burstMode === true;
    const shotsToFire = isBurst ? Math.min(3, weapon.ammoInMag) : 1;

    if (spec.magazineSize > 0) {
      weapon.ammoInMag = Math.max(0, weapon.ammoInMag - shotsToFire);
    }

    actor.nextFireAt = this.nowSec + (isBurst ? 0.45 : 60 / spec.fireRateRpm);
    if (spec.id === 'awp') {
      actor.scopeLevel = 0;
    }

    // Sound event
    let soundType: SoundEventType = `shoot_${weapon.id}` as SoundEventType;
    if (weapon.id === 'knife') soundType = 'knife_slash';
    else if (weapon.id === 'usp' && weapon.silenced) soundType = 'shoot_usp_silenced';
    else if (weapon.id === 'm4a1' && weapon.silenced) soundType = 'shoot_m4a1_silenced';

    callbacks.onSound({
      type: soundType,
      position: actor.position,
      volume: weapon.silenced ? 0.42 : 0.75,
    });

    const eyeHeight = actor.crouching ? 1.15 : 1.65;
    const eyeOrigin: Vec3 = {
      x: actor.position.x,
      y: actor.position.y + eyeHeight,
      z: actor.position.z,
    };
    const baseDir = getLookDirection(actor.yaw, actor.pitch);
    const muzzlePos: Vec3 = {
      x: eyeOrigin.x + baseDir.x * 0.65,
      y: eyeOrigin.y + baseDir.y * 0.65 - 0.08,
      z: eyeOrigin.z + baseDir.z * 0.65,
    };

    if (spec.fireMode !== 'melee') {
      callbacks.onImpact({
        position: muzzlePos,
        normal: baseDir,
        kind: 'muzzle',
        actorId: actor.id,
      });
    }

    for (let s = 0; s < shotsToFire; s++) {
      const spread = computeActorSpread(actor, weapon);
      const burstPitchOffset = isBurst ? s * 0.012 : 0;
      const burstDir = getLookDirection(actor.yaw, actor.pitch + burstPitchOffset);
      const shotDir = applySpreadToDirection(burstDir, spread);

      const hit = this.physics.raycastWorldAndActors(
        eyeOrigin,
        shotDir,
        spec.range,
        actor.id,
        this.snapshot.actors
      );

      if (spec.fireMode !== 'melee') {
        callbacks.onImpact({
          position: hit.point,
          normal: hit.normal,
          kind: 'tracer',
          from: muzzlePos,
          actorId: actor.id,
        });
      }

      if (hit.hit) {
        if (hit.actorId) {
          const target = this.snapshot.actors.find((a) => a.id === hit.actorId);
          if (
            target &&
            target.alive &&
            target.team !== actor.team &&
            !(hit.penetrated && spec.fireMode === 'melee')
          ) {
            const hitbox = hit.hitbox ?? 'chest';
            const penScale = hit.penetrated ? (hit.penetrationScale ?? 0.65) : 1.0;
            const rawResult = calculateBulletDamage(
              spec,
              hitbox,
              hit.distance,
              target,
              weapon.silenced
            );
            const hpDamage = Math.max(1, Math.round(rawResult.hpDamage * penScale));
            const armorDamage = Math.round(rawResult.armorDamage * penScale);
            if (hit.penetrated && hit.wallEntryPoint) {
              callbacks.onImpact({
                position: hit.wallEntryPoint,
                normal: hit.normal,
                kind: 'wall',
              });
            }
            this.applyDamageToActor(
              target,
              actor,
              hpDamage,
              armorDamage,
              weapon.id,
              hitbox === 'head',
              hit.point,
              hit.normal,
              callbacks
            );
          } else if (hit.penetrated && spec.fireMode === 'melee' && hit.wallEntryPoint) {
            callbacks.onImpact({
              position: hit.wallEntryPoint,
              normal: hit.normal,
              kind: 'wall',
            });
          }
        } else {
          callbacks.onImpact({
            position: hit.point,
            normal: hit.normal,
            kind: 'wall',
          });
        }
      }

      // Recoil kick & counter
      if (spec.recoilPerShot > 0) {
        const pat =
          spec.recoilPattern[Math.min(Math.floor(actor.recoilShots), spec.recoilPattern.length - 1)];
        const mult = (weapon.silenced ? 0.9 : 1.0) * (actor.crouching ? 0.8 : 1.0);
        const yKick = pat.y * mult;
        const xKick = pat.x * mult;
        actor.recoilShots = Math.min(25, actor.recoilShots + 1);
        actor.lastShotAt = this.nowSec;
        if (actor.isPlayer) {
          callbacks.onRecoilKick(yKick, -xKick);
        }
      }
    }
  }

  private applyDamageToActor(
    target: ActorState,
    attacker: ActorState | null,
    hpDamage: number,
    armorDamage: number,
    weaponId: WeaponId,
    headshot: boolean,
    hitPoint: Vec3,
    hitNormal: Vec3,
    callbacks: {
      onSound: (ev: SoundEvent) => void;
      onImpact: (fx: ImpactEffect) => void;
    }
  ): void {
    target.armor = Math.max(0, target.armor - armorDamage);
    target.hp = Math.max(0, target.hp - hpDamage);

    callbacks.onSound({
      type: headshot ? 'hit_headshot' : 'hit_flesh',
      position: hitPoint,
      volume: 0.65,
    });
    callbacks.onImpact({
      position: hitPoint,
      normal: hitNormal,
      kind: headshot ? 'headshot' : 'blood',
      actorId: target.id,
    });

    if (attacker && attacker.isPlayer && attacker.id !== target.id) {
      this.snapshot.hitMarkerUntil = this.nowSec + 0.18;
      this.snapshot.hitMarkerHeadshot = headshot;
    }

    if (target.isPlayer && attacker && attacker.id !== target.id) {
      const dx = attacker.position.x - target.position.x;
      const dz = attacker.position.z - target.position.z;
      const targetYaw = Math.atan2(-dx, -dz);
      this.snapshot.damageIndicatorAngle = normalizeAngle(targetYaw - target.yaw);
      this.snapshot.damageIndicatorUntil = this.nowSec + 0.9;
    }

    if (!target.isPlayer && attacker && attacker.id !== target.id) {
      this.botBrain.notifyBotDamaged(target.id, attacker.id, this.nowSec);
    }

    if (target.hp <= 0 && target.alive) {
      this.handleActorDeath(target, attacker, weaponId, headshot);
    }
  }

  private handleActorDeath(
    victim: ActorState,
    killer: ActorState | null,
    weaponId: WeaponId,
    headshot: boolean
  ): void {
    victim.alive = false;
    victim.hp = 0;
    victim.deaths += 1;
    victim.scopeLevel = 0;
    victim.reloadingUntil = 0;
    victim.flashBlindUntil = 0;
    this.reloadSlotMap.delete(victim.id);
    this.prevFireState.delete(victim.id);
    this.botUseIntent.delete(victim.id);
    this.botPlantIntent.delete(victim.id);
    if (victim.isPlayer) {
      this.snapshot.buyMenuOpen = false;
    }

    if (killer && killer.id !== victim.id && killer.team !== victim.team) {
      killer.kills += 1;
      const award = WEAPON_SPECS[weaponId]?.killAward ?? 300;
      killer.money = Math.min(ECONOMY_RULES.maxMoney, killer.money + award);
    }

    this.snapshot.killFeed.unshift({
      id: this.nextId('kf'),
      killerName: killer ? killer.name : 'Bomb',
      killerTeam: killer ? killer.team : 'T',
      victimName: victim.name,
      victimTeam: victim.team,
      weaponId,
      headshot,
      timestamp: this.nowSec,
    });
    if (this.snapshot.killFeed.length > 6) {
      this.snapshot.killFeed.length = 6;
    }

    // Drop C4 if victim was carrier
    if (this.snapshot.bomb.carrierId === victim.id && !this.snapshot.bomb.planted) {
      delete victim.weapons[4];
      this.snapshot.bomb.carrierId = null;
      this.snapshot.bomb.droppedPosition = {
        x: victim.position.x,
        y: victim.position.y,
        z: victim.position.z,
      };
    }

    // Cancel plant/defuse if victim was performing it
    if (this.snapshot.bomb.plantingActorId === victim.id) {
      this.snapshot.bomb.plantingActorId = null;
      this.snapshot.bomb.plantProgress = 0;
    }
    if (this.snapshot.bomb.defusingActorId === victim.id) {
      this.snapshot.bomb.defusingActorId = null;
      this.snapshot.bomb.defuseProgress = 0;
    }
  }

  private throwGrenade(
    actor: ActorState,
    kind: GrenadeKind,
    callbacks: { onSound: (ev: SoundEvent) => void }
  ): void {
    let bag = this.grenadeBags.get(actor.id);
    if (!bag) {
      bag = { [kind]: 1 };
      this.grenadeBags.set(actor.id, bag);
    }
    const count = bag[kind] ?? 1;
    const remaining = Math.max(0, count - 1);
    bag[kind] = remaining;

    const dir = getLookDirection(actor.yaw, actor.pitch);
    const eyeY = actor.position.y + (actor.crouching ? 1.15 : 1.65);
    const fuse = kind === 'flashbang' ? 1.5 : kind === 'smokegrenade' ? 1.8 : 1.9;

    const { bounds } = this.physics.getMap();
    const nadeMargin = 2.12;
    const minX = bounds.minX + nadeMargin;
    const maxX = bounds.maxX - nadeMargin;
    const minZ = bounds.minZ + nadeMargin;
    const maxZ = bounds.maxZ - nadeMargin;

    // Avoid spawning grenade inside solid walls when throwing while pressed against cover
    const spawnPos: Vec3 = {
      x: Math.max(minX, Math.min(maxX, actor.position.x + dir.x * 0.6)),
      y: eyeY + dir.y * 0.6,
      z: Math.max(minZ, Math.min(maxZ, actor.position.z + dir.z * 0.6)),
    };
    const eyePos: Vec3 = { x: actor.position.x, y: eyeY, z: actor.position.z };
    const clearSpawn = this.physics.hasLineOfSight(eyePos, spawnPos);
    const finalPos: Vec3 = clearSpawn
      ? spawnPos
      : {
          x: Math.max(minX, Math.min(maxX, actor.position.x + dir.x * 0.15)),
          y: eyeY + dir.y * 0.15,
          z: Math.max(minZ, Math.min(maxZ, actor.position.z + dir.z * 0.15)),
        };

    this.grenades.push({
      id: this.nextId('nade'),
      kind,
      ownerId: actor.id,
      ownerTeam: actor.team,
      position: finalPos,
      velocity: {
        x: dir.x * 16.5 + actor.velocity.x * 0.35,
        y: dir.y * 16.5 + 2.8,
        z: dir.z * 16.5 + actor.velocity.z * 0.35,
      },
      detonateAt: this.nowSec + fuse,
      detonated: false,
    });

    actor.nextFireAt = this.nowSec + 0.6;
    callbacks.onSound({
      type: 'radio_fire_in_the_hole',
      position: actor.position,
      volume: 0.65,
    });

    if (remaining > 0) {
      actor.weapons[5] = { id: kind, ammoInMag: remaining, ammoReserve: 0 };
    } else {
      const nextKind = GRENADE_ORDER.find((k) => (bag![k] ?? 0) > 0);
      if (nextKind) {
        actor.weapons[5] = {
          id: nextKind,
          ammoInMag: bag[nextKind] ?? 1,
          ammoReserve: 0,
        };
      } else {
        delete actor.weapons[5];
        const fallback: WeaponSlot = actor.weapons[1] ? 1 : actor.weapons[2] ? 2 : 3;
        if (actor.activeSlot !== fallback) {
          actor.previousSlot = fallback === 1 ? (actor.weapons[2] ? 2 : 3) : 3;
        }
        actor.activeSlot = fallback;
        actor.scopeLevel = 0;
        actor.reloadingUntil = 0;
        this.reloadSlotMap.delete(actor.id);
      }
    }
  }

  private handleGrenadeDetonation(
    g: GrenadeProjectile,
    callbacks: {
      onSound: (ev: SoundEvent) => void;
      onImpact: (fx: ImpactEffect) => void;
    }
  ): void {
    const owner = this.snapshot.actors.find((a) => a.id === g.ownerId) ?? null;

    if (g.kind === 'hegrenade') {
      callbacks.onSound({ type: 'grenade_explode', position: g.position, volume: 0.9 });
      callbacks.onImpact({
        position: g.position,
        normal: { x: 0, y: 1, z: 0 },
        kind: 'explosion',
      });

      const maxRadius = 8.5;
      for (const actor of this.snapshot.actors) {
        if (!actor.alive) continue;
        if (actor.team === g.ownerTeam && actor.id !== g.ownerId) continue;

        const targetCenter = {
          x: actor.position.x,
          y: actor.position.y + 1.0,
          z: actor.position.z,
        };
        const d = Math.hypot(
          targetCenter.x - g.position.x,
          targetCenter.y - g.position.y,
          targetCenter.z - g.position.z
        );
        if (d > maxRadius) continue;

        const los = this.physics.hasLineOfSight(g.position, targetCenter);
        const rawDmg = 98 * (1 - d / maxRadius) * (los ? 1.0 : 0.45) * (actor.id === g.ownerId ? 0.5 : 1);
        const pen = WEAPON_SPECS.hegrenade.armorPenetration;
        let hpDmg = actor.armor > 0 ? rawDmg * pen : rawDmg;
        let armorDmg = actor.armor > 0 ? (rawDmg - hpDmg) * 0.5 : 0;
        if (armorDmg > actor.armor) {
          hpDmg += (armorDmg - actor.armor) * 2;
          armorDmg = actor.armor;
        }
        const finalHpDmg = Math.round(hpDmg);
        const finalArmorDmg = Math.round(armorDmg);
        if (finalHpDmg > 0) {
          this.applyDamageToActor(
            actor,
            owner,
            finalHpDmg,
            finalArmorDmg,
            'hegrenade',
            false,
            targetCenter,
            { x: 0, y: 1, z: 0 },
            callbacks
          );
        }
      }
    } else if (g.kind === 'flashbang') {
      callbacks.onSound({ type: 'flash_ring', position: g.position, volume: 0.8 });
      callbacks.onImpact({
        position: g.position,
        normal: { x: 0, y: 1, z: 0 },
        kind: 'flash',
      });

      const maxFlashDist = 28;
      for (const actor of this.snapshot.actors) {
        if (!actor.alive) continue;
        const eye: Vec3 = {
          x: actor.position.x,
          y: actor.position.y + (actor.crouching ? 1.15 : 1.65),
          z: actor.position.z,
        };
        const dx = g.position.x - eye.x;
        const dy = g.position.y - eye.y;
        const dz = g.position.z - eye.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > maxFlashDist || d < 0.01) continue;
        if (!this.physics.hasLineOfSight(g.position, eye)) continue;

        const look = getLookDirection(actor.yaw, actor.pitch);
        const dot = (dx * look.x + dy * look.y + dz * look.z) / d;
        const distFactor = 1 - d / maxFlashDist;
        let duration = 0;
        if (dot > 0.25) {
          duration = Math.max(0.8, 3.8 * distFactor);
        } else if (d < 14) {
          duration = 0.85 * (1 - d / 14);
        }
        if (duration > 0.1) {
          actor.flashBlindUntil = Math.max(actor.flashBlindUntil, this.nowSec + duration);
        }
      }
    } else if (g.kind === 'smokegrenade') {
      callbacks.onSound({ type: 'smoke_hiss', position: g.position, volume: 0.7 });
      callbacks.onImpact({
        position: g.position,
        normal: { x: 0, y: 1, z: 0 },
        kind: 'smoke',
      });
      this.smokes.push({
        id: this.nextId('smoke'),
        position: { x: g.position.x, y: Math.max(0, g.position.y - 0.12), z: g.position.z },
        radius: 4.5,
        expiresAt: this.nowSec + 15,
      });
    }
  }

  private handleBombLifecycle(
    playerInput: PlayerInputState,
    playerBlocked: boolean,
    dt: number,
    callbacks: { onSound: (ev: SoundEvent) => void }
  ): void {
    const bomb = this.snapshot.bomb;
    const map = this.physics.getMap();

    // 1. Pick up dropped C4
    if (this.snapshot.phase === 'LIVE' && !bomb.planted && !bomb.carrierId && bomb.droppedPosition) {
      for (const actor of this.snapshot.actors) {
        if (!actor.alive || actor.team !== 'T') continue;
        const d = Math.hypot(
          actor.position.x - bomb.droppedPosition.x,
          actor.position.z - bomb.droppedPosition.z
        );
        const dy = Math.abs(actor.position.y - bomb.droppedPosition.y);
        if (d <= 2.0 && dy <= 2.2) {
          bomb.carrierId = actor.id;
          bomb.droppedPosition = null;
          actor.weapons[4] = createWeaponInstance('c4');
          break;
        }
      }
    }

    // 2. Planting C4
    if (this.snapshot.phase === 'LIVE' && !bomb.planted && bomb.carrierId) {
      const carrier = this.snapshot.actors.find((a) => a.id === bomb.carrierId && a.alive);
      if (!carrier) {
        bomb.plantingActorId = null;
        bomb.plantProgress = 0;
      } else {
        const input = carrier.isPlayer
          ? playerBlocked
            ? null
            : playerInput
          : this.getLastBotPlantIntent(carrier);

        const site = map.bombSites.find(
          (s) =>
            carrier.position.x >= s.minX &&
            carrier.position.x <= s.maxX &&
            carrier.position.y >= s.minY &&
            carrier.position.y <= s.maxY &&
            carrier.position.z >= s.minZ &&
            carrier.position.z <= s.maxZ
        );
        const horizSpeed = Math.hypot(carrier.velocity.x, carrier.velocity.z);
        const canPlant =
          Boolean(site) &&
          carrier.activeSlot === 4 &&
          carrier.grounded &&
          horizSpeed < 2.2 &&
          Boolean(input?.fire);

        if (canPlant && site) {
          if (bomb.plantingActorId !== carrier.id) {
            bomb.plantingActorId = carrier.id;
            bomb.plantProgress = 0;
            this.nextPlantSoundAt = 0;
          }
          if (this.nowSec >= this.nextPlantSoundAt) {
            callbacks.onSound({ type: 'bomb_plant', position: carrier.position, volume: 0.65 });
            this.nextPlantSoundAt = this.nowSec + 1.05;
          }
          bomb.plantProgress = Math.min(1, bomb.plantProgress + dt / 3.2);
          if (bomb.plantProgress >= 1) {
            delete carrier.weapons[4];
            const fallbackSlot: WeaponSlot = carrier.weapons[1]
              ? 1
              : carrier.weapons[2]
                ? 2
                : 3;
            carrier.activeSlot = fallbackSlot;
            carrier.previousSlot =
              fallbackSlot === 1 ? (carrier.weapons[2] ? 2 : 3) : 3;
            carrier.scopeLevel = 0;
            carrier.reloadingUntil = 0;
            this.reloadSlotMap.delete(carrier.id);
            bomb.carrierId = null;
            bomb.plantingActorId = null;
            bomb.plantProgress = 0;
            bomb.planted = true;
            bomb.site = site.id;
            bomb.position = { x: carrier.position.x, y: carrier.position.y, z: carrier.position.z };
            bomb.plantedAt = this.nowSec;
            bomb.fuseTimeSec = this.settings.bombFuseSec;
            bomb.remainingSec = this.settings.bombFuseSec;
            carrier.money = Math.min(
              ECONOMY_RULES.maxMoney,
              carrier.money + ECONOMY_RULES.plantBonus
            );

            this.snapshot.phase = 'BOMB_PLANTED';
            this.snapshot.phaseTimeRemainingSec = this.settings.bombFuseSec;
            this.nextBombBeepAt = this.nowSec + 0.5;
            this.snapshot.radioBanner = {
              text: 'Bomb has been planted!',
              until: this.nowSec + 3.5,
            };
            callbacks.onSound({ type: 'radio_bomb_planted', volume: 0.8 });
          }
        } else {
          bomb.plantingActorId = null;
          bomb.plantProgress = 0;
        }
      }
    }

    // 3. Defusing C4
    if (this.snapshot.phase === 'BOMB_PLANTED' && bomb.planted && bomb.position) {
      const defuseCandidate = (actor: ActorState): boolean => {
        if (!actor.alive || actor.team !== 'CT') return false;
        const d = Math.hypot(
          actor.position.x - bomb.position!.x,
          actor.position.z - bomb.position!.z
        );
        const dy = Math.abs(actor.position.y - bomb.position!.y);
        if (d > 2.8 || dy > 2.2) return false;
        if (actor.isPlayer) {
          return !playerBlocked && playerInput.use && !playerInput.fire;
        }
        return this.isBotDefusing(actor);
      };

      let currentDefuser = bomb.defusingActorId
        ? this.snapshot.actors.find((a) => a.id === bomb.defusingActorId)
        : undefined;

      if (!currentDefuser || !defuseCandidate(currentDefuser)) {
        bomb.defusingActorId = null;
        bomb.defuseProgress = 0;
        currentDefuser = this.snapshot.actors.find(defuseCandidate);
        if (currentDefuser) {
          bomb.defusingActorId = currentDefuser.id;
          bomb.defuseProgress = 0;
          currentDefuser.scopeLevel = 0;
          callbacks.onSound({
            type: 'bomb_defuse_start',
            position: bomb.position,
            volume: 0.7,
          });
        }
      }

      if (currentDefuser && bomb.defusingActorId === currentDefuser.id) {
        currentDefuser.scopeLevel = 0;
        const defuseTime = currentDefuser.hasDefuseKit ? 5.0 : 10.0;
        bomb.defuseProgress = Math.min(1, bomb.defuseProgress + dt / defuseTime);
        if (bomb.defuseProgress >= 1) {
          currentDefuser.money = Math.min(
            ECONOMY_RULES.maxMoney,
            currentDefuser.money + ECONOMY_RULES.defuseBonus
          );
          bomb.defusingActorId = null;
          bomb.defuseProgress = 0;
          callbacks.onSound({ type: 'bomb_defused', position: bomb.position, volume: 0.85 });
          this.endRound(
            'CT',
            'Counter-Terrorists Win — Bomb Defused',
            ECONOMY_RULES.winBombBonus,
            'radio_bomb_defused',
            callbacks
          );
        }
      }
    }
  }

  private getLastBotPlantIntent(bot: ActorState): { fire: boolean } {
    if (bot.activeSlot !== 4 || this.snapshot.phase !== 'LIVE') return { fire: false };
    if (!this.botPlantIntent.has(bot.id)) return { fire: false };
    const map = this.physics.getMap();
    const inSite = map.bombSites.some(
      (s) =>
        bot.position.x >= s.minX &&
        bot.position.x <= s.maxX &&
        bot.position.y >= s.minY &&
        bot.position.y <= s.maxY &&
        bot.position.z >= s.minZ &&
        bot.position.z <= s.maxZ
    );
    return { fire: inSite };
  }

  private isBotDefusing(bot: ActorState): boolean {
    if (!this.snapshot.bomb.position || this.snapshot.phase !== 'BOMB_PLANTED') return false;
    if (!this.botUseIntent.has(bot.id)) return false;
    const d = Math.hypot(
      bot.position.x - this.snapshot.bomb.position.x,
      bot.position.z - this.snapshot.bomb.position.z
    );
    const dy = Math.abs(bot.position.y - this.snapshot.bomb.position.y);
    return d <= 2.4 && dy <= 2.2;
  }

  private evaluateLiveWinConditions(callbacks: {
    onSound: (ev: SoundEvent) => void;
    onImpact: (fx: ImpactEffect) => void;
  }): void {
    const aliveCT = this.snapshot.actors.filter((a) => a.team === 'CT' && a.alive).length;
    const aliveT = this.snapshot.actors.filter((a) => a.team === 'T' && a.alive).length;

    if (aliveCT === 0) {
      this.endRound(
        'T',
        'Terrorists Win — Counter-Terrorists Eliminated',
        ECONOMY_RULES.winAliveBonus,
        'radio_t_win',
        callbacks
      );
    } else if (aliveT === 0) {
      this.endRound(
        'CT',
        'Counter-Terrorists Win — Terrorists Eliminated',
        ECONOMY_RULES.winAliveBonus,
        'radio_ct_win',
        callbacks
      );
    } else if (this.snapshot.phaseTimeRemainingSec <= 0) {
      this.endRound(
        'CT',
        'Counter-Terrorists Win — Target Saved',
        ECONOMY_RULES.winAliveBonus,
        'radio_ct_win',
        callbacks
      );
    }
  }

  private evaluatePlantedWinConditions(callbacks: {
    onSound: (ev: SoundEvent) => void;
    onImpact: (fx: ImpactEffect) => void;
  }): void {
    const aliveCT = this.snapshot.actors.filter((a) => a.team === 'CT' && a.alive).length;

    if (aliveCT === 0) {
      this.endRound(
        'T',
        'Terrorists Win — Counter-Terrorists Eliminated',
        ECONOMY_RULES.winAliveBonus,
        'radio_t_win',
        callbacks
      );
      return;
    }

    if (this.snapshot.phaseTimeRemainingSec <= 0) {
      const bombPos = this.snapshot.bomb.position;
      if (bombPos) {
        callbacks.onSound({ type: 'bomb_explode', position: bombPos, volume: 1.0 });
        callbacks.onImpact({
          position: bombPos,
          normal: { x: 0, y: 1, z: 0 },
          kind: 'explosion',
        });

        for (const actor of this.snapshot.actors) {
          if (!actor.alive) continue;
          const d = Math.hypot(
            actor.position.x - bombPos.x,
            actor.position.y - bombPos.y,
            actor.position.z - bombPos.z
          );
          if (d < 28) {
            const dmg = Math.round(500 * (1 - d / 30));
            actor.hp = Math.max(0, actor.hp - dmg);
            if (actor.hp <= 0) {
              this.handleActorDeath(actor, null, 'c4', false);
            }
          }
        }
        this.snapshot.bomb.carrierId = null;
        this.snapshot.bomb.plantingActorId = null;
        this.snapshot.bomb.plantProgress = 0;
        this.snapshot.bomb.defusingActorId = null;
        this.snapshot.bomb.defuseProgress = 0;
      }

      this.endRound(
        'T',
        'Terrorists Win — Target Bombed',
        ECONOMY_RULES.winBombBonus,
        'radio_t_win',
        callbacks
      );
    }
  }

  private endRound(
    winner: Team,
    reason: string,
    winBonus: number,
    soundType: SoundEventType,
    callbacks: { onSound: (ev: SoundEvent) => void }
  ): void {
    if (this.snapshot.phase === 'ROUND_END' || this.snapshot.phase === 'MATCH_END') return;

    if (winner === 'CT') {
      this.snapshot.ctScore += 1;
      this.snapshot.ctLossStreak = 0;
      this.snapshot.tLossStreak = Math.min(5, this.snapshot.tLossStreak + 1);
    } else {
      this.snapshot.tScore += 1;
      this.snapshot.tLossStreak = 0;
      this.snapshot.ctLossStreak = Math.min(5, this.snapshot.ctLossStreak + 1);
    }

    const loserStreak = winner === 'CT' ? this.snapshot.tLossStreak : this.snapshot.ctLossStreak;
    const lossBonus =
      ECONOMY_RULES.lossBase +
      Math.min(ECONOMY_RULES.lossMaxStreak, Math.max(0, loserStreak - 1)) *
        ECONOMY_RULES.lossIncrement;

    for (const actor of this.snapshot.actors) {
      const bonus = actor.team === winner ? winBonus : lossBonus;
      actor.money = Math.min(ECONOMY_RULES.maxMoney, actor.money + bonus);
    }

    this.snapshot.phase = 'ROUND_END';
    this.snapshot.phaseTimeRemainingSec = 5.0;
    this.snapshot.winnerTeam = winner;
    this.snapshot.roundEndReason = reason;
    this.snapshot.bomb.plantingActorId = null;
    this.snapshot.bomb.plantProgress = 0;
    this.snapshot.bomb.defusingActorId = null;
    this.snapshot.bomb.defuseProgress = 0;
    this.snapshot.radioBanner = { text: reason, until: this.nowSec + 4.5 };
    callbacks.onSound({ type: soundType, volume: 0.85 });
  }

  private advanceAfterRoundEnd(): void {
    const winTarget = Math.floor(this.settings.maxRounds / 2) + 1;
    if (
      this.snapshot.ctScore >= winTarget ||
      this.snapshot.tScore >= winTarget ||
      this.snapshot.roundNumber >= this.settings.maxRounds
    ) {
      this.snapshot.phase = 'MATCH_END';
      this.snapshot.buyMenuOpen = false;
      this.snapshot.pauseMenuOpen = false;
      this.snapshot.scoreboardOpen = false;
      const winner: Team | null =
        this.snapshot.ctScore > this.snapshot.tScore
          ? 'CT'
          : this.snapshot.tScore > this.snapshot.ctScore
            ? 'T'
            : null;
      this.snapshot.winnerTeam = winner;
      this.snapshot.roundEndReason = winner
        ? `${winner === 'CT' ? 'Counter-Terrorists' : 'Terrorists'} Win the Match (${this.snapshot.ctScore} - ${this.snapshot.tScore})`
        : `Match Tied (${this.snapshot.ctScore} - ${this.snapshot.tScore})`;
      return;
    }

    // Start next round
    this.snapshot.roundNumber += 1;
    this.snapshot.phase = 'FREEZE';
    this.snapshot.phaseTimeRemainingSec = this.settings.freezeTimeSec;
    this.snapshot.winnerTeam = null;
    this.snapshot.roundEndReason = null;
    this.snapshot.hitMarkerUntil = 0;
    this.snapshot.hitMarkerHeadshot = false;
    this.snapshot.damageIndicatorAngle = null;
    this.snapshot.damageIndicatorUntil = 0;
    this.snapshot.currentSpread = 0.005;
    this.nextBombBeepAt = 0;
    this.nextPlantSoundAt = 0;
    this.snapshot.radioBanner = {
      text: `Round ${this.snapshot.roundNumber} — Freeze Time`,
      until: this.nowSec + 2.5,
    };

    this.grenades = [];
    this.smokes = [];
    this.snapshot.bomb = {
      carrierId: null,
      droppedPosition: null,
      planted: false,
      site: null,
      position: null,
      plantedAt: 0,
      fuseTimeSec: this.settings.bombFuseSec,
      remainingSec: this.settings.bombFuseSec,
      defusingActorId: null,
      defuseProgress: 0,
      plantingActorId: null,
      plantProgress: 0,
    };

    const map = this.physics.getMap();
    const ctSpawns = map.spawns.filter((s) => s.team === 'CT');
    const tSpawns = map.spawns.filter((s) => s.team === 'T');
    let ctIdx = 0;
    let tIdx = 0;

    for (const actor of this.snapshot.actors) {
      const sp =
        actor.team === 'CT'
          ? ctSpawns[ctIdx++ % ctSpawns.length]
          : tSpawns[tIdx++ % tSpawns.length];
      const survived = actor.alive;

      actor.alive = true;
      actor.hp = 100;
      actor.position = { ...sp.position };
      actor.velocity = { x: 0, y: 0, z: 0 };
      actor.yaw = sp.yaw;
      actor.pitch = 0;
      actor.crouching = false;
      actor.grounded = true;
      actor.reloadingUntil = 0;
      actor.nextFireAt = 0;
      actor.scopeLevel = 0;
      actor.flashBlindUntil = 0;
      actor.recoilShots = 0;
      actor.lastShotAt = 0;
      delete actor.weapons[4];

      if (!survived) {
        actor.armor = 0;
        actor.hasHelmet = false;
        actor.hasDefuseKit = false;
        delete actor.weapons[1];
        delete actor.weapons[5];
        this.grenadeBags.delete(actor.id);
        const pistol: WeaponId = actor.team === 'CT' ? 'usp' : 'glock';
        actor.weapons[2] = createWeaponInstance(pistol);
        actor.weapons[3] = createWeaponInstance('knife');
      } else {
        if (!actor.weapons[2]) {
          const pistol: WeaponId = actor.team === 'CT' ? 'usp' : 'glock';
          actor.weapons[2] = createWeaponInstance(pistol);
        }
        if (!actor.weapons[3]) {
          actor.weapons[3] = createWeaponInstance('knife');
        }
      }

      actor.activeSlot = actor.weapons[1] ? 1 : 2;
      actor.previousSlot = actor.weapons[1] ? 2 : 3;
    }

    this.reloadSlotMap.clear();
    this.prevFireState.clear();
    this.nextFootstepAt.clear();
    this.botUseIntent.clear();
    this.botPlantIntent.clear();
    this.assignC4ToRandomT();
    this.botBrain.resetForRound(this.snapshot.roundNumber, this.snapshot.actors, map);
  }

  getGrenades(): GrenadeProjectile[] {
    return this.grenades;
  }

  getSmokeClouds(): SmokeCloud[] {
    return this.smokes;
  }
}
