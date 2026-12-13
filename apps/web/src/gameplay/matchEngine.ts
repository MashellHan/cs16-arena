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
  Team,
  WEAPON_SPECS,
  WeaponId,
  WeaponInstance,
  WeaponSlot,
} from '@cs16/shared';

function createWeaponInstance(id: WeaponId): WeaponInstance {
  const spec = WEAPON_SPECS[id];
  return {
    id,
    ammoInMag: spec.magazineSize,
    ammoReserve: spec.reserveMax,
    silenced: spec.hasSilencerToggle ? true : undefined,
    burstMode: spec.hasBurstToggle ? false : undefined,
  };
}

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

  constructor(private physics: PhysicsEnginePort) {
    this.snapshot = this.createEmptySnapshot();
    this.spawnMatchActors();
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

  private spawnMatchActors(): void {
    const map = this.physics.getMap();
    const ctSpawns = map.spawns.filter((s) => s.team === 'CT');
    const tSpawns = map.spawns.filter((s) => s.team === 'T');
    const actors: ActorState[] = [];
    const total = this.settings.botsPerTeam;

    const createActor = (team: Team, idx: number, isPlayer: boolean): ActorState => {
      const spawns = team === 'CT' ? ctSpawns : tSpawns;
      const sp = spawns[idx % spawns.length];
      const pistol: WeaponId = team === 'CT' ? 'usp' : 'glock';
      return {
        id: isPlayer ? 'player' : `${team.toLowerCase()}_bot_${idx}`,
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
    };

    const pTeam = this.settings.playerTeam;
    const otherTeam: Team = pTeam === 'CT' ? 'T' : 'CT';
    actors.push(createActor(pTeam, 0, true));
    for (let i = 1; i < total; i++) {
      actors.push(createActor(pTeam, i, false));
    }
    for (let i = 0; i < total; i++) {
      actors.push(createActor(otherTeam, i, false));
    }

    const firstT = actors.find((a) => a.team === 'T' && !a.isPlayer) ?? actors.find((a) => a.team === 'T');
    if (firstT) {
      firstT.weapons[4] = createWeaponInstance('c4');
      this.snapshot.bomb.carrierId = firstT.id;
    }

    this.snapshot.actors = actors;
  }

  getSnapshot(): MatchStateSnapshot {
    return this.snapshot;
  }

  startMatch(partial: Partial<MatchSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.snapshot = this.createEmptySnapshot();
    this.spawnMatchActors();
    this.snapshot.phase = 'FREEZE';
    this.snapshot.phaseTimeRemainingSec = this.settings.freezeTimeSec;
  }

  restartMatch(): void {
    this.startMatch(this.settings);
  }

  updateSettings(partial: Partial<MatchSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.snapshot.settings = { ...this.settings };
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
    if (!p || !p.alive || !p.weapons[slot] || p.activeSlot === slot) return;
    p.previousSlot = p.activeSlot;
    p.activeSlot = slot;
    p.scopeLevel = 0;
  }

  quickSwitchSlot(): void {
    const p = this.getPlayer();
    if (!p || !p.alive) return;
    if (p.weapons[p.previousSlot]) {
      const prev = p.activeSlot;
      p.activeSlot = p.previousSlot;
      p.previousSlot = prev;
      p.scopeLevel = 0;
    }
  }

  cycleSlot(delta: number): void {
    const p = this.getPlayer();
    if (!p || !p.alive) return;
    const slots = ([1, 2, 3, 4, 5] as WeaponSlot[]).filter((s) => Boolean(p.weapons[s]));
    if (slots.length <= 1) return;
    const idx = slots.indexOf(p.activeSlot);
    const next = slots[(idx + delta + slots.length) % slots.length];
    this.selectSlot(next);
  }

  toggleBuyMenu(open?: boolean): void {
    if (this.snapshot.phase === 'LOBBY') return;
    this.snapshot.buyMenuOpen = open ?? !this.snapshot.buyMenuOpen;
  }

  setScoreboardOpen(open: boolean): void {
    this.snapshot.scoreboardOpen = open;
  }

  setPauseMenuOpen(open: boolean): void {
    this.snapshot.pauseMenuOpen = open;
  }

  buyWeapon(weaponId: WeaponId): { ok: boolean; reason?: string } {
    const p = this.getPlayer();
    if (!p || !p.alive) return { ok: false, reason: 'Dead' };
    const spec = WEAPON_SPECS[weaponId];
    if (spec.teamRestriction !== 'BOTH' && spec.teamRestriction !== p.team) {
      return { ok: false, reason: 'Wrong team' };
    }
    if (p.money < spec.price) return { ok: false, reason: 'Not enough money' };
    p.money -= spec.price;
    p.weapons[spec.slot] = createWeaponInstance(weaponId);
    p.previousSlot = p.activeSlot;
    p.activeSlot = spec.slot;
    return { ok: true };
  }

  buyEquipment(item: 'kevlar' | 'kevlarHelmet' | 'defuseKit' | 'ammo'): { ok: boolean; reason?: string } {
    const p = this.getPlayer();
    if (!p || !p.alive) return { ok: false, reason: 'Dead' };
    if (item === 'kevlar') {
      if (p.money < BUY_EQUIPMENT_PRICES.kevlar) return { ok: false, reason: 'Not enough money' };
      p.money -= BUY_EQUIPMENT_PRICES.kevlar;
      p.armor = 100;
      return { ok: true };
    }
    if (item === 'kevlarHelmet') {
      if (p.money < BUY_EQUIPMENT_PRICES.kevlarHelmet) return { ok: false, reason: 'Not enough money' };
      p.money -= BUY_EQUIPMENT_PRICES.kevlarHelmet;
      p.armor = 100;
      p.hasHelmet = true;
      return { ok: true };
    }
    if (item === 'defuseKit') {
      if (p.team !== 'CT') return { ok: false, reason: 'CT only' };
      if (p.money < BUY_EQUIPMENT_PRICES.defuseKit) return { ok: false, reason: 'Not enough money' };
      p.money -= BUY_EQUIPMENT_PRICES.defuseKit;
      p.hasDefuseKit = true;
      return { ok: true };
    }
    for (const slot of [1, 2] as WeaponSlot[]) {
      const w = p.weapons[slot];
      if (w) w.ammoReserve = WEAPON_SPECS[w.id].reserveMax;
    }
    return { ok: true };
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
    this.nowSec += dt;
    if (this.snapshot.phase === 'LOBBY') return;

    if (this.snapshot.phase === 'FREEZE') {
      this.snapshot.phaseTimeRemainingSec = Math.max(0, this.snapshot.phaseTimeRemainingSec - dt);
      if (this.snapshot.phaseTimeRemainingSec <= 0) {
        this.snapshot.phase = 'LIVE';
        this.snapshot.phaseTimeRemainingSec = this.settings.roundTimeSec;
      }
      return;
    }

    const player = this.getPlayer();
    if (player && player.alive && !this.snapshot.buyMenuOpen && !this.snapshot.pauseMenuOpen) {
      this.physics.stepActorMovement(player, playerInput, dt);
      if (playerInput.fire && this.nowSec >= player.nextFireAt) {
        const active = player.weapons[player.activeSlot];
        if (active) {
          const spec = WEAPON_SPECS[active.id];
          if (spec.magazineSize === 0 || active.ammoInMag > 0) {
            if (spec.magazineSize > 0) active.ammoInMag -= 1;
            player.nextFireAt = this.nowSec + 60 / spec.fireRateRpm;
            callbacks.onSound({ type: `shoot_${active.id}` as SoundEvent['type'] });
            callbacks.onRecoilKick(spec.recoilPerShot * 0.5, 0);
            const dir = {
              x: -Math.sin(player.yaw) * Math.cos(player.pitch),
              y: Math.sin(player.pitch),
              z: -Math.cos(player.yaw) * Math.cos(player.pitch),
            };
            const hit = this.physics.raycastWorldAndActors(
              { x: player.position.x, y: player.position.y + 1.65, z: player.position.z },
              dir,
              spec.range,
              player.id,
              this.snapshot.actors
            );
            if (hit.hit) {
              callbacks.onImpact({
                position: hit.point,
                normal: hit.normal,
                kind: hit.actorId ? (hit.hitbox === 'head' ? 'headshot' : 'blood') : 'wall',
              });
              if (hit.actorId) {
                const target = this.snapshot.actors.find((a) => a.id === hit.actorId);
                if (target && target.team !== player.team) {
                  const dmg = hit.hitbox === 'head' ? spec.damage * spec.headshotMultiplier : spec.damage;
                  target.hp = Math.max(0, target.hp - Math.round(dmg));
                  if (target.hp <= 0) {
                    target.alive = false;
                    player.kills += 1;
                    target.deaths += 1;
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  getGrenades(): GrenadeProjectile[] {
    return this.grenades;
  }

  getSmokeClouds(): SmokeCloud[] {
    return this.smokes;
  }
}
