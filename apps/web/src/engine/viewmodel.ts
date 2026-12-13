import * as THREE from 'three';
import { WeaponId } from '@cs16/shared';

function makeBox(
  w: number,
  h: number,
  d: number,
  color: number,
  metalness = 0.25,
  roughness = 0.6
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  );
}

function makeCyl(
  rTop: number,
  rBot: number,
  len: number,
  color: number,
  metalness = 0.5,
  roughness = 0.45
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, len, 10),
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  );
  m.rotation.x = Math.PI / 2;
  return m;
}

export class FirstPersonViewmodel {
  readonly root = new THREE.Group();
  private weaponAnchor = new THREE.Group();
  private currentGroup: THREE.Group | null = null;
  private silencerMesh: THREE.Object3D | null = null;
  private muzzleFlash: THREE.Group;
  private c4Led: THREE.Mesh | null = null;

  private weaponId: WeaponId | undefined;
  private silenced = false;

  // Animation state
  private drawProgress = 1;
  private fireRecoil = 0;
  private knifeSlash = 0;
  private muzzleTimer = 0;
  private reloadTilt = 0;
  private walkPhase = 0;
  private idlePhase = 0;

  constructor() {
    this.root.add(this.weaponAnchor);

    // Muzzle flash star at barrel tip
    this.muzzleFlash = new THREE.Group();
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd26a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), flashMat);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), flashMat);
    f2.rotation.z = Math.PI / 4;
    this.muzzleFlash.add(f1, f2);
    this.muzzleFlash.visible = false;
    this.weaponAnchor.add(this.muzzleFlash);
  }

  setWeapon(weaponId: WeaponId | undefined, silenced = false): void {
    const changed = weaponId !== this.weaponId;
    const silencerChanged = silenced !== this.silenced;
    if (!changed && !silencerChanged) return;

    if (changed) {
      this.weaponId = weaponId;
      this.silenced = silenced;
      if (this.currentGroup) {
        this.weaponAnchor.remove(this.currentGroup);
        this.currentGroup = null;
      }
      this.silencerMesh = null;
      this.c4Led = null;

      if (!weaponId) return;

      const { group, silencer, muzzlePos, c4Led } = this.buildWeaponModel(weaponId);
      this.currentGroup = group;
      this.silencerMesh = silencer;
      this.c4Led = c4Led;
      this.muzzleFlash.position.copy(muzzlePos);
      this.weaponAnchor.add(group);
      this.drawProgress = 0;
      this.fireRecoil = 0;
      this.knifeSlash = 0;
    } else if (silencerChanged) {
      this.silenced = silenced;
    }

    if (this.silencerMesh) {
      this.silencerMesh.visible = Boolean(this.silenced);
    }
  }

  triggerFire(): void {
    if (this.weaponId === 'knife') {
      this.knifeSlash = 1;
      return;
    }
    if (this.weaponId === 'c4' || this.weaponId === 'hegrenade' || this.weaponId === 'flashbang' || this.weaponId === 'smokegrenade') {
      this.fireRecoil = 0.6;
      return;
    }
    this.fireRecoil = this.weaponId === 'awp' ? 1.35 : this.weaponId === 'deagle' ? 1.15 : 0.85;
    if (!this.silenced) {
      this.muzzleTimer = 0.045;
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI;
    }
  }

  setReloading(reloading: boolean): void {
    this.reloadTilt = THREE.MathUtils.lerp(this.reloadTilt, reloading ? 1 : 0, 0.22);
  }

  update(dt: number, moveSpeed: number, grounded: boolean, scoped: boolean): void {
    this.root.visible = Boolean(this.weaponId) && !scoped;
    if (!this.root.visible) {
      this.muzzleFlash.visible = false;
      return;
    }

    this.idlePhase += dt * 1.8;
    if (grounded && moveSpeed > 0.4) {
      this.walkPhase += dt * (4.5 + moveSpeed * 1.35);
    }

    this.drawProgress = Math.min(1, this.drawProgress + dt * 4.2);
    this.fireRecoil = Math.max(0, this.fireRecoil - dt * 7.5);
    this.knifeSlash = Math.max(0, this.knifeSlash - dt * 5.2);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleFlash.visible = false;
      }
    }

    if (this.c4Led) {
      const pulse = Math.sin(performance.now() * 0.008) > 0.2;
      (this.c4Led.material as THREE.MeshBasicMaterial).color.setHex(pulse ? 0xff2222 : 0x440909);
    }

    const drawOffset = (1 - this.drawProgress) * (1 - this.drawProgress);
    const bobAmount = grounded ? Math.min(1, moveSpeed / 6.5) * 0.014 : 0;
    const bobX = Math.cos(this.walkPhase * 0.5) * bobAmount;
    const bobY = Math.abs(Math.sin(this.walkPhase)) * bobAmount * 0.85;
    const idleY = Math.sin(this.idlePhase) * 0.003;

    const kickZ = this.fireRecoil * 0.055;
    const kickPitch = this.fireRecoil * 0.095;

    const slashSweep = Math.sin(this.knifeSlash * Math.PI);

    this.weaponAnchor.position.set(
      0.22 + bobX - slashSweep * 0.16,
      -0.21 - bobY + idleY - drawOffset * 0.18 - this.reloadTilt * 0.14,
      -0.38 + kickZ - slashSweep * 0.08
    );

    this.weaponAnchor.rotation.set(
      kickPitch - drawOffset * 0.5 - this.reloadTilt * 0.45 - slashSweep * 0.35,
      -0.06 + slashSweep * 0.55 - this.reloadTilt * 0.2,
      this.reloadTilt * 0.32 + slashSweep * 0.45
    );
  }

  getMuzzleWorldOffset(): THREE.Vector3 {
    return this.muzzleFlash.position.clone();
  }

  private buildWeaponModel(id: WeaponId): {
    group: THREE.Group;
    silencer: THREE.Object3D | null;
    muzzlePos: THREE.Vector3;
    c4Led: THREE.Mesh | null;
  } {
    const g = new THREE.Group();
    let silencer: THREE.Object3D | null = null;
    let muzzlePos = new THREE.Vector3(0, 0.04, -0.45);
    let c4Led: THREE.Mesh | null = null;

    // Tactical gloved hand / sleeve base
    const sleeve = makeBox(0.085, 0.085, 0.24, 0x2c363e, 0.1, 0.85);
    sleeve.position.set(0.02, -0.06, 0.18);
    const glove = makeBox(0.065, 0.065, 0.09, 0x1e2022, 0.05, 0.8);
    glove.position.set(0.0, -0.045, 0.04);
    g.add(sleeve, glove);

    if (id === 'knife') {
      const handle = makeBox(0.028, 0.032, 0.11, 0x2a241f, 0.1, 0.8);
      handle.position.set(0, -0.01, -0.01);
      const guard = makeBox(0.036, 0.05, 0.014, 0x3b3f44, 0.6, 0.4);
      guard.position.set(0, 0, -0.07);
      const blade = makeBox(0.008, 0.038, 0.18, 0xcad2d9, 0.85, 0.25);
      blade.position.set(0, 0.004, -0.16);
      const edge = makeBox(0.005, 0.018, 0.05, 0xdfe6ec, 0.9, 0.2);
      edge.position.set(0, 0.002, -0.26);
      g.add(handle, guard, blade, edge);
      muzzlePos = new THREE.Vector3(0, 0, -0.25);
    } else if (id === 'usp' || id === 'glock' || id === 'deagle') {
      const isDeagle = id === 'deagle';
      const isUsp = id === 'usp';
      const slideColor = isDeagle ? 0xbec6cc : isUsp ? 0x25282c : 0x1f2224;
      const frameColor = isDeagle ? 0x222428 : 0x191b1d;
      const len = isDeagle ? 0.25 : 0.19;

      const grip = makeBox(0.034, 0.095, 0.052, frameColor, 0.15, 0.75);
      grip.position.set(0, -0.04, 0.01);
      grip.rotation.x = 0.22;

      const frame = makeBox(0.034, 0.024, len, frameColor, 0.25, 0.6);
      frame.position.set(0, 0.012, -len * 0.4);

      const slide = makeBox(0.036, 0.032, len, slideColor, isDeagle ? 0.85 : 0.55, isDeagle ? 0.28 : 0.42);
      slide.position.set(0, 0.036, -len * 0.4);

      const sight = makeBox(0.01, 0.01, 0.01, 0xe0e0e0, 0.2, 0.5);
      sight.position.set(0, 0.055, -len * 0.82);
      g.add(grip, frame, slide, sight);

      if (isUsp) {
        const sup = makeCyl(0.016, 0.016, 0.16, 0x1f2326, 0.5, 0.45);
        sup.position.set(0, 0.032, -len * 0.9 - 0.075);
        g.add(sup);
        silencer = sup;
      }
      muzzlePos = new THREE.Vector3(0, 0.036, -len - (isUsp ? 0.12 : 0.04));
    } else if (id === 'mp5') {
      const body = makeBox(0.048, 0.068, 0.28, 0x202428, 0.45, 0.5);
      body.position.set(0, 0.02, -0.1);
      const barrel = makeCyl(0.013, 0.013, 0.14, 0x1a1c1e, 0.7, 0.35);
      barrel.position.set(0, 0.025, -0.29);
      const handguard = makeBox(0.044, 0.048, 0.13, 0x171a1c, 0.15, 0.8);
      handguard.position.set(0, 0.008, -0.21);
      const mag = makeBox(0.026, 0.14, 0.036, 0x1c1f22, 0.5, 0.5);
      mag.position.set(0, -0.075, -0.14);
      mag.rotation.x = -0.25;
      const sightRing = makeBox(0.026, 0.028, 0.02, 0x2b3036, 0.6, 0.4);
      sightRing.position.set(0, 0.066, -0.22);
      g.add(body, barrel, handguard, mag, sightRing);
      muzzlePos = new THREE.Vector3(0, 0.025, -0.37);
    } else if (id === 'ak47') {
      const receiver = makeBox(0.048, 0.062, 0.28, 0x26282a, 0.6, 0.42);
      receiver.position.set(0, 0.018, -0.06);
      const woodGuard = makeBox(0.044, 0.046, 0.16, 0x824722, 0.05, 0.75);
      woodGuard.position.set(0, 0.01, -0.26);
      const woodStock = makeBox(0.042, 0.065, 0.18, 0x763e1c, 0.05, 0.75);
      woodStock.position.set(0, -0.005, 0.14);
      const barrel = makeCyl(0.011, 0.011, 0.24, 0x202224, 0.75, 0.35);
      barrel.position.set(0, 0.022, -0.44);
      const gasTube = makeCyl(0.009, 0.009, 0.18, 0x2d3033, 0.65, 0.4);
      gasTube.position.set(0, 0.042, -0.32);
      const mag = makeBox(0.028, 0.17, 0.055, 0x453528, 0.45, 0.55);
      mag.position.set(0, -0.095, -0.14);
      mag.rotation.x = -0.32;
      const frontPost = makeBox(0.01, 0.025, 0.01, 0x1b1d1e, 0.6, 0.4);
      frontPost.position.set(0, 0.045, -0.52);
      g.add(receiver, woodGuard, woodStock, barrel, gasTube, mag, frontPost);
      muzzlePos = new THREE.Vector3(0, 0.022, -0.57);
    } else if (id === 'm4a1') {
      const receiver = makeBox(0.048, 0.064, 0.26, 0x23272c, 0.55, 0.45);
      receiver.position.set(0, 0.02, -0.06);
      const carryHandle = makeBox(0.028, 0.028, 0.14, 0x202428, 0.5, 0.45);
      carryHandle.position.set(0, 0.064, -0.04);
      const handguard = makeBox(0.046, 0.05, 0.17, 0x1b1d20, 0.2, 0.75);
      handguard.position.set(0, 0.02, -0.26);
      const barrel = makeCyl(0.01, 0.01, 0.18, 0x232629, 0.75, 0.35);
      barrel.position.set(0, 0.024, -0.42);
      const mag = makeBox(0.026, 0.14, 0.05, 0x353a3f, 0.55, 0.45);
      mag.position.set(0, -0.08, -0.11);
      mag.rotation.x = -0.15;
      const frontSight = makeBox(0.012, 0.036, 0.022, 0x22262a, 0.6, 0.4);
      frontSight.position.set(0, 0.054, -0.36);

      const sup = makeCyl(0.018, 0.018, 0.18, 0x1c1f22, 0.55, 0.45);
      sup.position.set(0, 0.024, -0.56);
      silencer = sup;

      g.add(receiver, carryHandle, handguard, barrel, mag, frontSight, sup);
      muzzlePos = new THREE.Vector3(0, 0.024, -0.62);
    } else if (id === 'awp') {
      const chassis = makeBox(0.054, 0.068, 0.36, 0x45583a, 0.15, 0.75);
      chassis.position.set(0, 0.012, -0.08);
      const barrel = makeCyl(0.012, 0.014, 0.44, 0x1e2124, 0.8, 0.3);
      barrel.position.set(0, 0.03, -0.45);
      const scopeTube = makeCyl(0.018, 0.018, 0.24, 0x1a1c1e, 0.65, 0.35);
      scopeTube.position.set(0, 0.072, -0.12);
      const scopeBell = makeCyl(0.024, 0.018, 0.06, 0x1a1c1e, 0.65, 0.35);
      scopeBell.position.set(0, 0.072, -0.25);
      const mag = makeBox(0.034, 0.06, 0.06, 0x202325, 0.5, 0.5);
      mag.position.set(0, -0.035, -0.12);
      g.add(chassis, barrel, scopeTube, scopeBell, mag);
      muzzlePos = new THREE.Vector3(0, 0.03, -0.68);
    } else if (id === 'c4') {
      const pack = makeBox(0.14, 0.07, 0.18, 0x4b533c, 0.1, 0.85);
      pack.position.set(-0.02, 0.0, -0.09);
      const pad = makeBox(0.07, 0.014, 0.08, 0x232629, 0.2, 0.7);
      pad.position.set(-0.02, 0.038, -0.09);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.01, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff2222 })
      );
      led.position.set(0.02, 0.044, -0.14);
      c4Led = led;
      g.add(pack, pad, led);
      muzzlePos = new THREE.Vector3(0, 0, -0.2);
    } else {
      // Grenades (HE / Flash / Smoke)
      const col = id === 'hegrenade' ? 0x3b4d31 : id === 'flashbang' ? 0xb4bcc2 : 0x5c666d;
      const body =
        id === 'hegrenade'
          ? new THREE.Mesh(
              new THREE.SphereGeometry(0.042, 10, 10),
              new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 })
            )
          : makeCyl(0.032, 0.032, 0.11, col, 0.4, 0.5);
      if (id !== 'hegrenade') {
        body.rotation.x = 0;
      }
      body.position.set(0, 0.01, -0.08);
      const lever = makeBox(0.014, 0.045, 0.01, 0x26292c, 0.6, 0.4);
      lever.position.set(0.025, 0.035, -0.08);
      g.add(body, lever);
      muzzlePos = new THREE.Vector3(0, 0.02, -0.14);
    }

    return { group: g, silencer, muzzlePos, c4Led };
  }
}

export function buildThirdPersonWeaponMesh(weaponId: WeaponId): THREE.Group {
  const g = new THREE.Group();
  if (weaponId === 'knife') {
    const blade = makeBox(0.02, 0.03, 0.22, 0xd0d7de, 0.8, 0.3);
    blade.position.z = -0.14;
    g.add(blade);
  } else if (weaponId === 'usp' || weaponId === 'glock' || weaponId === 'deagle') {
    const col = weaponId === 'deagle' ? 0xbac2c8 : 0x22252a;
    const p = makeBox(0.04, 0.07, 0.22, col, 0.5, 0.45);
    p.position.z = -0.12;
    g.add(p);
  } else if (weaponId === 'awp') {
    const body = makeBox(0.06, 0.09, 0.65, 0x45583a, 0.2, 0.7);
    body.position.z = -0.25;
    const barrel = makeBox(0.025, 0.025, 0.45, 0x1d2023, 0.7, 0.3);
    barrel.position.set(0, 0.02, -0.68);
    g.add(body, barrel);
  } else if (weaponId === 'c4') {
    const c4 = makeBox(0.16, 0.08, 0.2, 0x4b533c, 0.1, 0.8);
    c4.position.z = -0.1;
    g.add(c4);
  } else {
    const col = weaponId === 'ak47' ? 0x6a3c1f : 0x22262b;
    const body = makeBox(0.055, 0.085, 0.52, col, 0.4, 0.55);
    body.position.z = -0.22;
    const barrel = makeBox(0.024, 0.024, 0.28, 0x1a1d20, 0.7, 0.35);
    barrel.position.set(0, 0.015, -0.52);
    g.add(body, barrel);
  }
  return g;
}
