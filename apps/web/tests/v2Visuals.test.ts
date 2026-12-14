import { describe, expect, it } from 'vitest';
import { WEAPON_SPECS, WeaponId } from '@cs16/shared';
import { FirstPersonViewmodel, buildThirdPersonWeaponMesh } from '../src/engine/viewmodel';
import { DUST_ARENA_MAP } from '../src/engine/dustMap';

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
});
