import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ActorState, WEAPON_SPECS, WeaponId } from '@cs16/shared';
import { FirstPersonViewmodel, buildThirdPersonWeaponMesh } from '../src/engine/viewmodel';
import { createCharacterRig, updateCharacterRig } from '../src/engine/characterRig';
import { DUST_ARENA_MAP } from '../src/engine/dustMap';
import {
  disposeTransientObject,
  enforceFxBudget,
  MAX_TRANSIENT_FX,
} from '../src/engine/renderer';
import {
  disposeMaterialTextureSet,
  MaterialTextureSet,
} from '../src/engine/proceduralTextures';

describe('V2 Visual Fidelity & Asset Contracts', () => {
  it('provides distinct first-person viewmodel meshes with tactical hands and muzzle positions for all 12 weapons', () => {
    const vm = new FirstPersonViewmodel();
    const weapons: WeaponId[] = [
      'knife', 'usp', 'glock', 'deagle', 'mp5', 'ak47', 'm4a1', 'awp',
      'c4', 'hegrenade', 'flashbang', 'smokegrenade',
    ];

    for (const id of weapons) {
      vm.setWeapon(id, id === 'usp' || id === 'm4a1');
      vm.update(0.016, 0, true, false);
      expect(vm.root.visible).toBe(true);
      const muzzle = vm.getMuzzleWorldOffset();
      expect(muzzle.z).toBeLessThan(0);

      const tpMesh = buildThirdPersonWeaponMesh(id);
      expect(tpMesh.children.length).toBeGreaterThan(0);
    }

    // Scoped state hides viewmodel so scope reticle overlay renders cleanly
    vm.setWeapon('awp', false);
    vm.update(0.016, 0, true, true);
    expect(vm.root.visible).toBe(false);
  });

  it('contains rich de_dust2 landmark colliders, bomb sites A/B, and multi-route waypoints', () => {
    expect(DUST_ARENA_MAP.bombSites).toHaveLength(2);
    expect(DUST_ARENA_MAP.colliders.length).toBeGreaterThan(20);
    const areas = new Set(DUST_ARENA_MAP.waypoints.map((w) => w.area));
    expect(areas.has('T_SPAWN')).toBe(true);
    expect(areas.has('CT_SPAWN')).toBe(true);
    expect(areas.has('MID_DOORS')).toBe(true);
    expect(areas.has('A_LONG')).toBe(true);
    expect(areas.has('A_SITE')).toBe(true);
    expect(areas.has('B_TUNNELS')).toBe(true);
    expect(areas.has('B_SITE')).toBe(true);
    expect(WEAPON_SPECS.awp.hasScope).toBe(true);
  });

  it('disposes transient Mesh/Sprite GPU resources while preserving shared shell geometry/material', () => {
    const sharedGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.02, 6);
    const sharedMat = new THREE.MeshStandardMaterial({ color: 0xd9a844 });
    const sharedGeoSpy = vi.spyOn(sharedGeo, 'dispose');
    const sharedMatSpy = vi.spyOn(sharedMat, 'dispose');

    const ownedGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
    const ownedMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const ownedGeoSpy = vi.spyOn(ownedGeo, 'dispose');
    const ownedMatSpy = vi.spyOn(ownedMat, 'dispose');

    const spriteMat = new THREE.SpriteMaterial({ color: 0xd4d9dd });
    const spriteMatSpy = vi.spyOn(spriteMat, 'dispose');

    const group = new THREE.Group();
    group.add(new THREE.Mesh(sharedGeo, sharedMat));
    group.add(new THREE.Mesh(ownedGeo, ownedMat));
    group.add(new THREE.Sprite(spriteMat));

    disposeTransientObject(group, new Set([sharedGeo]), new Set([sharedMat]));

    expect(sharedGeoSpy).not.toHaveBeenCalled();
    expect(sharedMatSpy).not.toHaveBeenCalled();
    expect(ownedGeoSpy).toHaveBeenCalledTimes(1);
    expect(ownedMatSpy).toHaveBeenCalledTimes(1);
    expect(spriteMatSpy).toHaveBeenCalledTimes(1);

    sharedGeo.dispose();
    sharedMat.dispose();
  });

  it('disposes old weapon geometry on FirstPersonViewmodel & CharacterRig swaps', () => {
    const vm = new FirstPersonViewmodel();
    vm.setWeapon('ak47', false);
    const akMeshes: THREE.Mesh[] = [];
    vm.root.traverse((c) => {
      if (c instanceof THREE.Mesh && c.geometry) akMeshes.push(c);
    });
    expect(akMeshes.length).toBeGreaterThan(3);
    const vmDisposeSpies = akMeshes.slice(-3).map((m) => vi.spyOn(m.geometry, 'dispose'));

    // Switching weapon must dispose previous weapon group's geometries
    vm.setWeapon('m4a1', true);
    for (const spy of vmDisposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
    vm.dispose();

    // CharacterRig third-person weapon swap disposes old weapon meshes
    const rig = createCharacterRig('CT');
    const actor: ActorState = {
      id: 'ct_bot_1',
      name: 'CT Bot 1',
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
      activeSlot: 1,
      previousSlot: 2,
      weapons: {
        1: { id: 'm4a1', ammoInMag: 30, ammoReserve: 90 },
        2: { id: 'usp', ammoInMag: 12, ammoReserve: 100 },
      },
      reloadingUntil: 0,
      nextFireAt: 0,
      scopeLevel: 0,
      flashBlindUntil: 0,
      recoilShots: 0,
      lastShotAt: 0,
    };

    updateCharacterRig(rig, actor, 1 / 60);
    expect(rig.weaponMesh).toBeDefined();
    const oldRigWeaponMeshes: THREE.Mesh[] = [];
    rig.weaponMesh!.traverse((c) => {
      if (c instanceof THREE.Mesh) oldRigWeaponMeshes.push(c);
    });
    expect(oldRigWeaponMeshes.length).toBeGreaterThan(0);
    const rigGeoSpies = oldRigWeaponMeshes.map((m) => vi.spyOn(m.geometry, 'dispose'));

    actor.activeSlot = 2;
    updateCharacterRig(rig, actor, 1 / 60);
    for (const spy of rigGeoSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
  });

  it('evicts oldest transient FX when MAX_TRANSIENT_FX budget is reached and disposes procedural textures', () => {
    const list: Array<{ id: number; disposed: boolean }> = [];
    const evictedIds: number[] = [];

    for (let i = 0; i < MAX_TRANSIENT_FX + 15; i++) {
      enforceFxBudget(list, MAX_TRANSIENT_FX, (item) => {
        item.disposed = true;
        evictedIds.push(item.id);
      });
      list.push({ id: i, disposed: false });
    }

    expect(list.length).toBe(MAX_TRANSIENT_FX);
    expect(evictedIds.length).toBe(15);
    expect(evictedIds[0]).toBe(0);
    expect(evictedIds[14]).toBe(14);
    expect(list[0].id).toBe(15);

    const makeTex = () => ({ dispose: vi.fn() }) as unknown as THREE.CanvasTexture;
    const makePair = () => ({ map: makeTex(), normalMap: makeTex() });
    const fakeSet: MaterialTextureSet = {
      sand: makePair(),
      sand_wall: makePair(),
      crate_wood: makePair(),
      crate_metal: makePair(),
      door_metal: makePair(),
      concrete: makePair(),
      brick: makePair(),
      gunmetal: makeTex(),
      wood_stock: makeTex(),
      glove: makeTex(),
      siteA: makeTex(),
      siteB: makeTex(),
      sky: makeTex(),
      smoke: makeTex(),
    };

    disposeMaterialTextureSet(fakeSet);

    expect(fakeSet.sand.map.dispose).toHaveBeenCalledTimes(1);
    expect(fakeSet.sand.normalMap.dispose).toHaveBeenCalledTimes(1);
    expect(fakeSet.brick.normalMap.dispose).toHaveBeenCalledTimes(1);
    expect(fakeSet.smoke.dispose).toHaveBeenCalledTimes(1);
    expect(fakeSet.sky.dispose).toHaveBeenCalledTimes(1);
  });

  it('reuses and disposes viewmodel C4 LED/flash materials, guards non-finite update dt, and resets rig arms on respawn', () => {
    const vm = new FirstPersonViewmodel();
    vm.setWeapon('c4', false);
    const c4LedMat = (vm as unknown as { c4LedMat: THREE.MeshBasicMaterial }).c4LedMat;
    const flashMat = (vm as unknown as { flashMat: THREE.MeshBasicMaterial }).flashMat;
    const flashCoreMat = (vm as unknown as { flashCoreMat: THREE.MeshBasicMaterial }).flashCoreMat;
    const ledSpy = vi.spyOn(c4LedMat, 'dispose');
    const flashSpy = vi.spyOn(flashMat, 'dispose');
    const coreSpy = vi.spyOn(flashCoreMat, 'dispose');

    // Non-finite dt/speed must never poison weaponAnchor coordinates
    vm.update(Number.NaN, Number.POSITIVE_INFINITY, true, false);
    vm.update(0.016, Number.NaN, true, false);
    expect(Number.isFinite(vm.root.children[0].position.x)).toBe(true);
    expect(Number.isFinite(vm.root.children[0].position.y)).toBe(true);

    vm.dispose();
    expect(ledSpy).toHaveBeenCalledTimes(1);
    expect(flashSpy).toHaveBeenCalledTimes(1);
    expect(coreSpy).toHaveBeenCalledTimes(1);

    // CharacterRig: dying splays armL/armR.rotation.z; respawning next round must reset arm z rotations to 0
    const rig = createCharacterRig('T');
    const actor: ActorState = {
      id: 't_bot_respawn',
      name: 'T Bot',
      team: 'T',
      isPlayer: false,
      alive: false,
      hp: 0,
      armor: 0,
      hasHelmet: false,
      hasDefuseKit: false,
      money: 800,
      kills: 0,
      deaths: 1,
      assists: 0,
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      crouching: false,
      grounded: true,
      activeSlot: 2,
      previousSlot: 3,
      weapons: { 2: { id: 'glock', ammoInMag: 20, ammoReserve: 120 } },
      reloadingUntil: 0,
      nextFireAt: 0,
      scopeLevel: 0,
      flashBlindUntil: 0,
      recoilShots: 0,
      lastShotAt: 0,
    };

    updateCharacterRig(rig, actor, 0.5);
    expect(Math.abs(rig.armL.rotation.z)).toBeGreaterThan(0.2);
    expect(Math.abs(rig.armR.rotation.z)).toBeGreaterThan(0.2);

    actor.alive = true;
    actor.hp = 100;
    updateCharacterRig(rig, actor, 1 / 60);
    expect(rig.armL.rotation.z).toBe(0);
    expect(rig.armR.rotation.z).toBe(0);
    expect(rig.deathBlend).toBe(0);
  });
});
