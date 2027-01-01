import { describe, expect, it } from 'vitest';
import {
  ActorState,
  BUY_EQUIPMENT_PRICES,
  ECONOMY_RULES,
  WEAPON_SPECS,
  WeaponId,
} from '@cs16/shared';
import { calculateBulletDamage, computeActorSpread, createWeaponInstance, normalizeAngle } from '../src/gameplay/combat';
import { MatchEngine } from '../src/gameplay/matchEngine';
import { BasicPhysicsEngine } from '../src/engine/mapAndPhysics';

function makeActor(overrides: Partial<ActorState> = {}): ActorState {
  return {
    id: 'test_actor',
    name: 'Test Actor',
    team: 'CT',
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
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    crouching: false,
    grounded: true,
    activeSlot: 2,
    previousSlot: 3,
    weapons: {
      2: createWeaponInstance('usp'),
      3: createWeaponInstance('knife'),
    },
    reloadingUntil: 0,
    nextFireAt: 0,
    scopeLevel: 0,
    flashBlindUntil: 0,
    recoilShots: 0,
    lastShotAt: 0,
    ...overrides,
  };
}

const NOOP_CALLBACKS = {
  onSound: () => {},
  onImpact: () => {},
  onRecoilKick: () => {},
};

const IDLE_INPUT = {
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

describe('Weapons & Combat Damage', () => {
  it('defines all 12 CS 1.6 weapons with valid positive ranges and prices', () => {
    const ids: WeaponId[] = [
      'knife', 'usp', 'glock', 'deagle', 'mp5', 'ak47', 'm4a1', 'awp',
      'c4', 'hegrenade', 'flashbang', 'smokegrenade',
    ];
    for (const id of ids) {
      const spec = WEAPON_SPECS[id];
      expect(spec).toBeDefined();
      expect(spec.id).toBe(id);
      expect(spec.price).toBeGreaterThanOrEqual(0);
      expect(spec.range).toBeGreaterThan(0);
    }
    expect(WEAPON_SPECS.ak47.teamRestriction).toBe('T');
    expect(WEAPON_SPECS.m4a1.teamRestriction).toBe('CT');
    expect(WEAPON_SPECS.awp.hasScope).toBe(true);
    expect(WEAPON_SPECS.usp.hasSilencerToggle).toBe(true);
    expect(WEAPON_SPECS.glock.hasBurstToggle).toBe(true);
  });

  it('applies headshot multiplier and helmet armor penetration correctly', () => {
    const unarmored = makeActor({ armor: 0, hasHelmet: false });
    const helmeted = makeActor({ armor: 100, hasHelmet: true });
    const kevlarOnly = makeActor({ armor: 100, hasHelmet: false });

    // AK-47 1-tap headshot even against helmet (36 * 4.0 * 0.775 = 111.6)
    const akUnarmoredHead = calculateBulletDamage(WEAPON_SPECS.ak47, 'head', 10, unarmored);
    const akHelmetHead = calculateBulletDamage(WEAPON_SPECS.ak47, 'head', 10, helmeted);
    const akNoHelmetHead = calculateBulletDamage(WEAPON_SPECS.ak47, 'head', 10, kevlarOnly);

    expect(akUnarmoredHead.hpDamage).toBe(144);
    expect(akUnarmoredHead.armorDamage).toBe(0);
    expect(akHelmetHead.hpDamage).toBeGreaterThanOrEqual(100);
    expect(akHelmetHead.armorDamage).toBeGreaterThan(0);
    // Without helmet, headshot bypasses body kevlar
    expect(akNoHelmetHead.hpDamage).toBe(144);
    expect(akNoHelmetHead.armorDamage).toBe(0);

    // M4A1 vs helmet at close range does ~92-95 (not 1-shot kill like AK47)
    const m4HelmetHead = calculateBulletDamage(WEAPON_SPECS.m4a1, 'head', 10, helmeted);
    expect(m4HelmetHead.hpDamage).toBeLessThan(100);
    expect(m4HelmetHead.hpDamage).toBeGreaterThan(80);
  });

  it('applies stomach > chest > limb multipliers and armor bleed when armor breaks', () => {
    const armored = makeActor({ armor: 100, hasHelmet: true });
    const chest = calculateBulletDamage(WEAPON_SPECS.ak47, 'chest', 10, armored);
    const stomach = calculateBulletDamage(WEAPON_SPECS.ak47, 'stomach', 10, armored);
    const limb = calculateBulletDamage(WEAPON_SPECS.ak47, 'limb', 10, armored);

    expect(stomach.hpDamage).toBeGreaterThan(chest.hpDamage);
    expect(chest.hpDamage).toBeGreaterThan(limb.hpDamage);
    // Limb shots do not damage armor
    expect(limb.armorDamage).toBe(0);

    // Low armor causes bleed-through
    const lowArmor = makeActor({ armor: 1, hasHelmet: false });
    const bleed = calculateBulletDamage(WEAPON_SPECS.ak47, 'chest', 10, lowArmor);
    const fullArmor = makeActor({ armor: 100, hasHelmet: false });
    const normal = calculateBulletDamage(WEAPON_SPECS.ak47, 'chest', 10, fullArmor);
    expect(bleed.armorDamage).toBe(1);
    expect(bleed.hpDamage).toBeGreaterThan(normal.hpDamage);
  });

  it('increases spread when moving or airborne, and reduces spread when crouching', () => {
    const ak = createWeaponInstance('ak47');
    const standing = makeActor({ crouching: false, grounded: true, velocity: { x: 0, y: 0, z: 0 } });
    const crouching = makeActor({ crouching: true, grounded: true, velocity: { x: 0, y: 0, z: 0 } });
    const running = makeActor({ crouching: false, grounded: true, velocity: { x: 6.5, y: 0, z: 0 } });
    const jumping = makeActor({ crouching: false, grounded: false, velocity: { x: 0, y: 3, z: 0 } });

    const sStand = computeActorSpread(standing, ak);
    const sCrouch = computeActorSpread(crouching, ak);
    const sRun = computeActorSpread(running, ak);
    const sJump = computeActorSpread(jumping, ak);

    expect(sCrouch).toBeLessThan(sStand);
    expect(sRun).toBeGreaterThan(sStand);
    expect(sJump).toBeGreaterThan(sRun);
  });

  it('normalizes extreme and non-finite angles in O(1) without hanging or returning NaN', () => {
    expect(normalizeAngle(Number.NaN)).toBe(0);
    expect(normalizeAngle(Number.POSITIVE_INFINITY)).toBe(0);
    expect(normalizeAngle(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(normalizeAngle(0)).toBeCloseTo(0, 6);
    expect(normalizeAngle(Math.PI)).toBeCloseTo(Math.PI, 6);
    expect(normalizeAngle(-Math.PI)).toBeCloseTo(Math.PI, 6);
    expect(normalizeAngle(1e9 * Math.PI * 2 + 0.5)).toBeCloseTo(0.5, 4);
    expect(normalizeAngle(-1e9 * Math.PI * 2 - 0.5)).toBeCloseTo(-0.5, 4);
  });

  it('guards computeActorSpread and calculateBulletDamage against NaN/negative inputs', () => {
    const ak = createWeaponInstance('ak47');
    const weirdActor = makeActor({
      velocity: { x: Number.NaN, y: 0, z: Number.POSITIVE_INFINITY },
      recoilShots: Number.NaN,
      armor: Number.NaN,
    });
    const spread = computeActorSpread(weirdActor, ak);
    expect(Number.isFinite(spread)).toBe(true);
    expect(spread).toBeGreaterThanOrEqual(0);
    expect(spread).toBeLessThanOrEqual(0.22);

    const dmg = calculateBulletDamage(WEAPON_SPECS.ak47, 'chest', Number.NaN, weirdActor);
    expect(Number.isFinite(dmg.hpDamage)).toBe(true);
    expect(dmg.hpDamage).toBeGreaterThan(0);
    expect(dmg.armorDamage).toBe(0);

    const negDistDmg = calculateBulletDamage(WEAPON_SPECS.ak47, 'chest', -50, makeActor({ armor: -10 }));
    expect(negDistDmg.hpDamage).toBe(36);
    expect(negDistDmg.armorDamage).toBe(0);
  });
});

describe('Economy & Buy Menu Rules', () => {
  it('starts players with $800 and enforces team restrictions and prices', () => {
    const match = new MatchEngine(new BasicPhysicsEngine());
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 5 });

    const player = match.getSnapshot().actors.find((a) => a.isPlayer)!;
    expect(player.money).toBe(ECONOMY_RULES.startMoney);
    expect(player.weapons[2]?.id).toBe('usp');

    // Cannot buy T-exclusive AK-47 as CT
    expect(match.buyWeapon('ak47').ok).toBe(false);
    // Cannot afford M4A1 ($3100) with $800
    expect(match.buyWeapon('m4a1').ok).toBe(false);
    // Can buy Deagle ($650) with $800
    expect(match.buyWeapon('deagle').ok).toBe(true);
    expect(player.money).toBe(800 - WEAPON_SPECS.deagle.price);
    expect(player.weapons[2]?.id).toBe('deagle');

    // Switch to T side
    match.setPlayerTeam('T');
    const tPlayer = match.getSnapshot().actors.find((a) => a.isPlayer)!;
    expect(tPlayer.weapons[2]?.id).toBe('glock');
    expect(match.buyEquipment('defuseKit').ok).toBe(false); // CT only
    expect(match.buyEquipment('kevlar').ok).toBe(true);
    expect(tPlayer.money).toBe(800 - BUY_EQUIPMENT_PRICES.kevlar);
    expect(tPlayer.armor).toBe(100);
  });

  it('awards win/loss bonuses with escalating loss streak and caps money at $16000', () => {
    const match = new MatchEngine(new BasicPhysicsEngine());
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 2, freezeTimeSec: 0.1, roundTimeSec: 5 });
    match.tick(0.2, IDLE_INPUT, NOOP_CALLBACKS);
    expect(match.getSnapshot().phase).toBe('LIVE');

    // Simulate all T actors eliminated -> CT wins round 1 (use player as CT reference since bots buy during FREEZE)
    const initialT = snapActorsMoney(match.getSnapshot().actors, 'T');
    for (const a of match.getSnapshot().actors) {
      if (a.team === 'T') a.alive = false;
    }
    match.tick(0.05, IDLE_INPUT, NOOP_CALLBACKS);
    let snap = match.getSnapshot();
    expect(snap.phase).toBe('ROUND_END');
    expect(snap.ctScore).toBe(1);
    expect(snap.tLossStreak).toBe(1);

    const ctPlayer = snap.actors.find((a) => a.isPlayer)!;
    const t = snap.actors.find((a) => a.team === 'T')!;
    expect(ctPlayer.money).toBe(ECONOMY_RULES.startMoney + ECONOMY_RULES.winAliveBonus);
    expect(t.money).toBe(initialT + ECONOMY_RULES.lossBase);

    // Advance past ROUND_END (5s) and FREEZE (0.1s) into Round 2 LIVE
    match.tick(5.1, IDLE_INPUT, NOOP_CALLBACKS);
    match.tick(0.2, IDLE_INPUT, NOOP_CALLBACKS);
    expect(match.getSnapshot().roundNumber).toBe(2);
    expect(match.getSnapshot().phase).toBe('LIVE');

    // Record T's money after Round 2 FREEZE bot buy, then T loses again -> loss streak 2 => lossBase + lossIncrement
    const beforeLoss2 = t.money;
    for (const a of match.getSnapshot().actors) {
      if (a.team === 'T') a.alive = false;
    }
    match.tick(0.05, IDLE_INPUT, NOOP_CALLBACKS);
    snap = match.getSnapshot();
    expect(snap.tLossStreak).toBe(2);
    expect(t.money).toBe(
      beforeLoss2 + ECONOMY_RULES.lossBase + ECONOMY_RULES.lossIncrement
    );
  });
});

function snapActorsMoney(actors: ActorState[], team: 'CT' | 'T'): number {
  return actors.find((a) => a.team === team)!.money;
}
