import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { WEAPON_SPECS, WeaponId } from '@cs16/shared';
import { FirstPersonViewmodel, buildThirdPersonWeaponMesh } from '../src/engine/viewmodel';
import { DUST_ARENA_MAP } from '../src/engine/dustMap';
import { disposeTransientObject } from '../src/engine/renderer';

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
});
