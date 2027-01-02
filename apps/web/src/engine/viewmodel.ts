import * as THREE from 'three';
import { WeaponId } from '@cs16/shared';
import { MaterialTextureSet } from './proceduralTextures';

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material
): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

function makeCyl(
  rTop: number,
  rBot: number,
  len: number,
  mat: THREE.Material,
  radialSegs = 12
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, radialSegs), mat);
  m.rotation.x = Math.PI / 2;
  return m;
}

export interface EjectShellEvent {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
}

function disposeGroupGeometry(group: THREE.Object3D): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      child.geometry.dispose();
    }
  });
}

export class FirstPersonViewmodel {
  readonly root = new THREE.Group();
  private weaponAnchor = new THREE.Group();
  private currentGroup: THREE.Group | null = null;
  private silencerMesh: THREE.Object3D | null = null;
  private slideOrBolt: THREE.Object3D | null = null;
  private c4Led: THREE.Mesh | null = null;
  private muzzleFlash: THREE.Group;

  private weaponId: WeaponId | undefined;
  private silenced = false;

  // Materials
  private gunmetalMat: THREE.MeshStandardMaterial;
  private darkSteelMat: THREE.MeshStandardMaterial;
  private chromeMat: THREE.MeshStandardMaterial;
  private polymerMat: THREE.MeshStandardMaterial;
  private woodMat: THREE.MeshStandardMaterial;
  private oliveChassisMat: THREE.MeshStandardMaterial;
  private sleeveMat: THREE.MeshStandardMaterial;
  private cuffMat: THREE.MeshStandardMaterial;
  private gloveMat: THREE.MeshStandardMaterial;
  private knuckleMat: THREE.MeshStandardMaterial;
  private skinMat: THREE.MeshStandardMaterial;
  private brassMat: THREE.MeshStandardMaterial;
  private sightDotMat: THREE.MeshBasicMaterial;
  private scopeGlassMat: THREE.MeshStandardMaterial;
  private c4LedMat: THREE.MeshBasicMaterial;
  private flashMat: THREE.MeshBasicMaterial;
  private flashCoreMat: THREE.MeshBasicMaterial;

  // Animation state
  private drawProgress = 1;
  private fireRecoil = 0;
  private slideKick = 0;
  private knifeSlash = 0;
  private muzzleTimer = 0;
  private reloadTilt = 0;
  private walkPhase = 0;
  private idlePhase = 0;
  private basePos = new THREE.Vector3(0.17, -0.17, -0.32);
  private ejectLocalPos = new THREE.Vector3(0.03, 0.04, -0.14);

  constructor(textures?: MaterialTextureSet) {
    this.gunmetalMat = new THREE.MeshStandardMaterial({
      map: textures?.gunmetal ?? null,
      color: 0x9aa6b2,
      emissive: 0x161b20,
      metalness: 0.72,
      roughness: 0.3,
    });
    this.darkSteelMat = new THREE.MeshStandardMaterial({
      map: textures?.gunmetal ?? null,
      color: 0x606973,
      emissive: 0x101316,
      metalness: 0.65,
      roughness: 0.36,
    });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd8e2ec,
      emissive: 0x1e242a,
      metalness: 0.88,
      roughness: 0.18,
    });
    this.polymerMat = new THREE.MeshStandardMaterial({
      color: 0x474e56,
      emissive: 0x101214,
      metalness: 0.16,
      roughness: 0.64,
    });
    this.woodMat = new THREE.MeshStandardMaterial({
      map: textures?.wood_stock ?? null,
      color: 0xe29a62,
      emissive: 0x1c0f06,
      metalness: 0.05,
      roughness: 0.52,
    });
    this.oliveChassisMat = new THREE.MeshStandardMaterial({
      color: 0x678054,
      emissive: 0x10160c,
      metalness: 0.14,
      roughness: 0.6,
    });
    this.sleeveMat = new THREE.MeshStandardMaterial({
      map: textures?.glove ?? null,
      color: 0xdce4d2,
      emissive: 0x141812,
      metalness: 0.04,
      roughness: 0.84,
    });
    this.cuffMat = new THREE.MeshStandardMaterial({
      color: 0x555e49,
      emissive: 0x0e100c,
      metalness: 0.05,
      roughness: 0.85,
    });
    this.gloveMat = new THREE.MeshStandardMaterial({
      color: 0x4a5056,
      emissive: 0x121416,
      metalness: 0.08,
      roughness: 0.72,
    });
    this.knuckleMat = new THREE.MeshStandardMaterial({
      color: 0x7b838c,
      emissive: 0x141618,
      metalness: 0.25,
      roughness: 0.55,
    });
    this.skinMat = new THREE.MeshStandardMaterial({
      color: 0xe0b28a,
      emissive: 0x1c120a,
      metalness: 0.02,
      roughness: 0.72,
    });
    this.brassMat = new THREE.MeshStandardMaterial({
      color: 0xe2b44e,
      emissive: 0x1c1406,
      metalness: 0.85,
      roughness: 0.22,
    });
    this.sightDotMat = new THREE.MeshBasicMaterial({ color: 0x9bf59b });
    this.scopeGlassMat = new THREE.MeshStandardMaterial({
      color: 0x3b8eb3,
      emissive: 0x0d2836,
      metalness: 0.9,
      roughness: 0.08,
    });
    this.c4LedMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });

    this.root.add(this.weaponAnchor);

    // 3-plane star muzzle flash
    this.muzzleFlash = new THREE.Group();
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xffcf58,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.flashCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff5c0,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), this.flashMat);
      p.rotation.z = (i * Math.PI) / 3;
      this.muzzleFlash.add(p);
    }
    const core = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08), this.flashCoreMat);
    this.muzzleFlash.add(core);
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
        disposeGroupGeometry(this.currentGroup);
        this.currentGroup = null;
      }
      this.silencerMesh = null;
      this.slideOrBolt = null;
      this.c4Led = null;

      if (!weaponId) return;

      const built = this.buildWeaponModel(weaponId);
      this.currentGroup = built.group;
      this.silencerMesh = built.silencer;
      this.slideOrBolt = built.slideOrBolt;
      this.c4Led = built.c4Led;
      this.basePos.copy(built.basePos);
      this.ejectLocalPos.copy(built.ejectPos);
      this.muzzleFlash.position.copy(built.muzzlePos);
      this.weaponAnchor.add(built.group);
      this.drawProgress = 0;
      this.fireRecoil = 0;
      this.slideKick = 0;
      this.knifeSlash = 0;
    } else if (silencerChanged) {
      this.silenced = silenced;
    }

    if (this.silencerMesh) {
      this.silencerMesh.visible = Boolean(this.silenced);
    }
  }

  triggerFire(): { shouldEjectShell: boolean } {
    if (this.weaponId === 'knife') {
      this.knifeSlash = 1;
      return { shouldEjectShell: false };
    }
    if (
      this.weaponId === 'c4' ||
      this.weaponId === 'hegrenade' ||
      this.weaponId === 'flashbang' ||
      this.weaponId === 'smokegrenade'
    ) {
      this.fireRecoil = 0.6;
      return { shouldEjectShell: false };
    }
    this.fireRecoil = this.weaponId === 'awp' ? 1.45 : this.weaponId === 'deagle' ? 1.2 : 0.85;
    this.slideKick = 1.0;
    if (!this.silenced) {
      this.muzzleTimer = 0.048;
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI;
      const sc = this.weaponId === 'awp' || this.weaponId === 'deagle' ? 1.35 : 0.95;
      this.muzzleFlash.scale.setScalar(sc);
    }
    return { shouldEjectShell: true };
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
    if (!Number.isFinite(dt) || dt <= 0) {
      return;
    }
    const safeSpeed = Number.isFinite(moveSpeed) ? Math.max(0, moveSpeed) : 0;

    this.idlePhase += dt * 1.9;
    if (grounded && safeSpeed > 0.4) {
      this.walkPhase += dt * (4.8 + safeSpeed * 1.35);
    }

    this.drawProgress = Math.min(1, this.drawProgress + dt * 4.4);
    this.fireRecoil = Math.max(0, this.fireRecoil - dt * 7.8);
    this.slideKick = Math.max(0, this.slideKick - dt * (this.weaponId === 'awp' ? 2.5 : 14));
    this.knifeSlash = Math.max(0, this.knifeSlash - dt * 5.2);

    if (this.slideOrBolt) {
      const travel = this.weaponId === 'awp' ? 0.045 : 0.032;
      this.slideOrBolt.position.z =
        (this.slideOrBolt.userData.baseZ as number) + this.slideKick * travel;
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleFlash.visible = false;
      }
    }

    if (this.c4Led) {
      const pulse = Math.sin(performance.now() * 0.0085) > 0.2;
      (this.c4Led.material as THREE.MeshBasicMaterial).color.setHex(pulse ? 0xff2222 : 0x440909);
    }

    const drawOffset = (1 - this.drawProgress) * (1 - this.drawProgress);
    const bobAmount = grounded ? Math.min(1, safeSpeed / 6.5) * 0.013 : 0;
    const bobX = Math.cos(this.walkPhase * 0.5) * bobAmount;
    const bobY = Math.abs(Math.sin(this.walkPhase)) * bobAmount * 0.85;
    const idleY = Math.sin(this.idlePhase) * 0.0025;

    const kickZ = this.fireRecoil * 0.048;
    const kickPitch = this.fireRecoil * 0.088;
    const slashSweep = Math.sin(this.knifeSlash * Math.PI);

    this.weaponAnchor.position.set(
      this.basePos.x + bobX - slashSweep * 0.16,
      this.basePos.y - bobY + idleY - drawOffset * 0.17 - this.reloadTilt * 0.12,
      this.basePos.z + kickZ - slashSweep * 0.08
    );

    this.weaponAnchor.rotation.set(
      kickPitch - drawOffset * 0.45 - this.reloadTilt * 0.42 - slashSweep * 0.35,
      -0.065 + slashSweep * 0.52 - this.reloadTilt * 0.18,
      this.reloadTilt * 0.35 + slashSweep * 0.42
    );
  }

  getMuzzleWorldOffset(): THREE.Vector3 {
    return this.muzzleFlash.position.clone();
  }

  getEjectPortPosition(): THREE.Vector3 {
    return this.ejectLocalPos.clone().add(this.weaponAnchor.position);
  }

  dispose(): void {
    if (this.currentGroup) {
      this.weaponAnchor.remove(this.currentGroup);
      disposeGroupGeometry(this.currentGroup);
      this.currentGroup = null;
    }
    disposeGroupGeometry(this.muzzleFlash);
    const mats: THREE.Material[] = [
      this.gunmetalMat,
      this.darkSteelMat,
      this.chromeMat,
      this.polymerMat,
      this.woodMat,
      this.oliveChassisMat,
      this.sleeveMat,
      this.cuffMat,
      this.gloveMat,
      this.knuckleMat,
      this.skinMat,
      this.brassMat,
      this.sightDotMat,
      this.scopeGlassMat,
      this.c4LedMat,
      this.flashMat,
      this.flashCoreMat,
    ];
    for (const m of mats) m.dispose();
  }

  private addArticulatedFingers(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    rotZ: number,
    spread = 0.011
  ): void {
    for (let i = 0; i < 4; i++) {
      const f = makeCyl(0.0052, 0.0046, 0.036, this.skinMat, 8);
      f.rotation.z = rotZ;
      f.position.set(x, y - i * spread * 0.45, z - i * spread);
      parent.add(f);
    }
  }

  private addTacticalHands(
    g: THREE.Group,
    mode: 'pistol' | 'rifle' | 'knife' | 'utility'
  ): void {
    // Right forearm (tapered camo cylinder + wrist strap + fingerless padded glove)
    const rightArm = new THREE.Group();
    const rSleeve = makeCyl(0.034, 0.044, 0.23, this.sleeveMat, 12);
    rSleeve.position.set(0.04, -0.082, 0.155);
    rSleeve.rotation.set(Math.PI / 2 + 0.25, 0, -0.2);

    const rCuff = makeCyl(0.033, 0.034, 0.028, this.cuffMat, 12);
    rCuff.position.set(0.018, -0.056, 0.055);
    rCuff.rotation.set(Math.PI / 2 + 0.22, 0, -0.15);

    const rPalm = makeBox(0.042, 0.052, 0.062, this.gloveMat);
    rPalm.position.set(0.008, -0.042, 0.012);
    rPalm.rotation.x = 0.22;

    const rKnuckle = makeBox(0.02, 0.044, 0.022, this.knuckleMat);
    rKnuckle.position.set(0.026, -0.04, 0.008);
    rKnuckle.rotation.x = 0.22;

    const rThumb = makeCyl(0.006, 0.005, 0.042, this.skinMat, 8);
    rThumb.position.set(-0.022, -0.014, 0.004);
    rThumb.rotation.y = 0.28;

    this.addArticulatedFingers(rightArm, -0.012, -0.032, -0.004, 1.25, 0.011);
    rightArm.add(rSleeve, rCuff, rPalm, rKnuckle, rThumb);
    g.add(rightArm);

    if (mode === 'rifle') {
      // Left support forearm cradling handguard
      const lSleeve = makeCyl(0.033, 0.043, 0.24, this.sleeveMat, 12);
      lSleeve.position.set(-0.11, -0.072, -0.06);
      lSleeve.rotation.set(Math.PI / 2 + 0.16, 0, 0.56);

      const lCuff = makeCyl(0.032, 0.033, 0.028, this.cuffMat, 12);
      lCuff.position.set(-0.052, -0.045, -0.165);
      lCuff.rotation.set(Math.PI / 2 + 0.14, 0, 0.45);

      const lGlove = makeBox(0.046, 0.036, 0.064, this.gloveMat);
      lGlove.position.set(-0.015, -0.026, -0.22);
      lGlove.rotation.y = 0.25;

      const lKnuckle = makeBox(0.048, 0.014, 0.024, this.knuckleMat);
      lKnuckle.position.set(-0.022, -0.018, -0.215);
      lKnuckle.rotation.y = 0.25;

      this.addArticulatedFingers(g, 0.018, -0.014, -0.205, 0.45, 0.011);
      g.add(lSleeve, lCuff, lGlove, lKnuckle);
    } else if (mode === 'pistol') {
      // Classic CS 1.6 two-handed Weaver pistol support grip
      const lSleeve = makeCyl(0.032, 0.042, 0.22, this.sleeveMat, 12);
      lSleeve.position.set(-0.105, -0.082, 0.085);
      lSleeve.rotation.set(Math.PI / 2 + 0.22, 0, 0.54);

      const lCuff = makeCyl(0.031, 0.032, 0.026, this.cuffMat, 12);
      lCuff.position.set(-0.052, -0.062, 0.028);
      lCuff.rotation.set(Math.PI / 2 + 0.18, 0, 0.46);

      const lGlove = makeBox(0.046, 0.042, 0.058, this.gloveMat);
      lGlove.position.set(-0.014, -0.048, 0.004);
      lGlove.rotation.y = 0.32;

      const lKnuckle = makeBox(0.02, 0.038, 0.046, this.knuckleMat);
      lKnuckle.position.set(-0.034, -0.048, 0.002);
      lKnuckle.rotation.y = 0.32;

      this.addArticulatedFingers(g, 0.008, -0.042, -0.01, 1.3, 0.01);
      g.add(lSleeve, lCuff, lGlove, lKnuckle);
    } else if (mode === 'utility') {
      const lSleeve = makeCyl(0.032, 0.042, 0.21, this.sleeveMat, 12);
      lSleeve.position.set(-0.105, -0.072, 0.045);
      lSleeve.rotation.set(Math.PI / 2 + 0.18, 0, 0.5);
      const lGlove = makeBox(0.044, 0.04, 0.056, this.gloveMat);
      lGlove.position.set(-0.052, -0.012, -0.075);
      g.add(lSleeve, lGlove);
    }
  }

  private buildWeaponModel(id: WeaponId): {
    group: THREE.Group;
    silencer: THREE.Object3D | null;
    slideOrBolt: THREE.Object3D | null;
    c4Led: THREE.Mesh | null;
    basePos: THREE.Vector3;
    muzzlePos: THREE.Vector3;
    ejectPos: THREE.Vector3;
  } {
    const g = new THREE.Group();
    let silencer: THREE.Object3D | null = null;
    let slideOrBolt: THREE.Object3D | null = null;
    let c4Led: THREE.Mesh | null = null;
    let basePos = new THREE.Vector3(0.16, -0.15, -0.30);
    let muzzlePos = new THREE.Vector3(0, 0.04, -0.45);
    let ejectPos = new THREE.Vector3(0.03, 0.04, -0.12);

    if (id === 'knife') {
      basePos.set(0.16, -0.105, -0.31);
      this.addTacticalHands(g, 'knife');

      const handle = makeCyl(0.016, 0.018, 0.11, this.woodMat, 10);
      handle.position.set(0, -0.02, -0.01);
      handle.rotation.x = Math.PI / 2 + 0.3;

      const guard = makeBox(0.016, 0.054, 0.014, this.brassMat);
      guard.position.set(0, 0.004, -0.065);
      guard.rotation.x = 0.25;

      const blade = makeBox(0.007, 0.038, 0.175, this.chromeMat);
      blade.position.set(0, 0.025, -0.155);
      blade.rotation.x = 0.15;

      const spine = makeBox(0.009, 0.01, 0.165, this.darkSteelMat);
      spine.position.set(0, 0.041, -0.15);
      spine.rotation.x = 0.15;

      const tip = makeBox(0.006, 0.024, 0.045, this.chromeMat);
      tip.position.set(0, 0.032, -0.255);
      tip.rotation.x = 0.22;

      g.add(handle, guard, blade, spine, tip);
      muzzlePos.set(0, 0.03, -0.25);
    } else if (id === 'usp' || id === 'glock' || id === 'deagle') {
      basePos.set(0.145, -0.092, -0.32);
      this.addTacticalHands(g, 'pistol');

      const isDeagle = id === 'deagle';
      const isUsp = id === 'usp';
      const slideMat = isDeagle ? this.chromeMat : this.gunmetalMat;
      const slideLen = isDeagle ? 0.255 : 0.195;

      // Pistol grip + trigger guard + trigger
      const grip = makeBox(0.032, 0.095, 0.05, this.polymerMat);
      grip.position.set(0, -0.042, 0.01);
      grip.rotation.x = 0.24;

      const trigGuard = makeBox(0.012, 0.024, 0.046, this.polymerMat);
      trigGuard.position.set(0, -0.008, -0.045);
      const trigger = makeBox(0.006, 0.018, 0.008, this.chromeMat);
      trigger.position.set(0, -0.004, -0.035);
      trigger.rotation.x = 0.3;

      const frame = makeBox(
        0.032,
        0.022,
        slideLen * 0.94,
        isDeagle ? this.darkSteelMat : this.polymerMat
      );
      frame.position.set(0, 0.012, -slideLen * 0.42);

      // Underbarrel accessory rail accent
      const rail = makeBox(0.024, 0.007, 0.065, this.gunmetalMat);
      rail.position.set(0, 0.001, -slideLen * 0.65);

      // Moving slide with beveled top spine
      const slideGroup = new THREE.Group();
      const slideBaseZ = -slideLen * 0.44;
      slideGroup.position.set(0, 0.036, slideBaseZ);
      slideGroup.userData.baseZ = slideBaseZ;

      const slideMain = makeBox(0.035, 0.026, slideLen, slideMat);
      const slideBevel = makeBox(0.026, 0.008, slideLen * 0.98, slideMat);
      slideBevel.position.y = 0.015;
      slideGroup.add(slideMain, slideBevel);

      if (isDeagle) {
        const rib = makeBox(0.022, 0.012, slideLen * 0.85, this.chromeMat);
        rib.position.set(0, 0.019, -0.012);
        slideGroup.add(rib);
      }

      // Ejection port barrel hood contrast
      const port = makeBox(0.024, 0.009, 0.044, isDeagle ? this.darkSteelMat : this.chromeMat);
      port.position.set(0.006, 0.016, -0.015);
      slideGroup.add(port);

      // Rear + front sights with glowing tritium dots
      const rearL = makeBox(0.008, 0.012, 0.012, this.darkSteelMat);
      rearL.position.set(-0.01, 0.022, slideLen * 0.44);
      const rearR = makeBox(0.008, 0.012, 0.012, this.darkSteelMat);
      rearR.position.set(0.01, 0.022, slideLen * 0.44);
      const rearDotL = makeBox(0.003, 0.004, 0.003, this.sightDotMat);
      rearDotL.position.set(-0.01, 0.023, slideLen * 0.448);
      const rearDotR = makeBox(0.003, 0.004, 0.003, this.sightDotMat);
      rearDotR.position.set(0.01, 0.023, slideLen * 0.448);

      const frontS = makeBox(0.007, 0.013, 0.012, this.darkSteelMat);
      frontS.position.set(0, 0.022, -slideLen * 0.44);
      const frontDot = makeBox(0.004, 0.005, 0.004, this.sightDotMat);
      frontDot.position.set(0, 0.024, -slideLen * 0.43);
      slideGroup.add(rearL, rearR, rearDotL, rearDotR, frontS, frontDot);

      slideOrBolt = slideGroup;
      g.add(grip, trigGuard, trigger, frame, rail, slideGroup);

      if (isUsp) {
        const supGroup = new THREE.Group();
        const sup = makeCyl(0.016, 0.016, 0.155, this.gunmetalMat, 14);
        sup.position.set(0, 0.034, -slideLen * 0.92 - 0.075);
        const supRing = makeCyl(0.0175, 0.0175, 0.018, this.darkSteelMat, 14);
        supRing.position.set(0, 0.034, -slideLen * 0.92 - 0.01);
        supGroup.add(sup, supRing);
        g.add(supGroup);
        silencer = supGroup;
      }

      ejectPos.set(0.025, 0.045, -0.08);
      muzzlePos.set(0, 0.036, -slideLen - (isUsp ? 0.14 : 0.04));
    } else if (id === 'mp5') {
      basePos.set(0.155, -0.115, -0.34);
      this.addTacticalHands(g, 'rifle');

      const grip = makeBox(0.032, 0.088, 0.045, this.polymerMat);
      grip.position.set(0, -0.04, 0.01);
      grip.rotation.x = 0.25;

      const receiver = makeBox(0.046, 0.062, 0.28, this.gunmetalMat);
      receiver.position.set(0, 0.022, -0.1);

      const handguard = makeBox(0.048, 0.052, 0.15, this.polymerMat);
      handguard.position.set(0, 0.008, -0.23);

      const barrel = makeCyl(0.012, 0.012, 0.14, this.darkSteelMat);
      barrel.position.set(0, 0.025, -0.34);

      const mag = makeBox(0.026, 0.15, 0.038, this.darkSteelMat);
      mag.position.set(0, -0.075, -0.15);
      mag.rotation.x = -0.28;

      const bolt = makeBox(0.014, 0.014, 0.055, this.chromeMat);
      bolt.position.set(0.022, 0.032, -0.1);
      bolt.userData.baseZ = -0.1;
      slideOrBolt = bolt;

      const frontHood = makeCyl(0.015, 0.015, 0.022, this.darkSteelMat, 10);
      frontHood.position.set(0, 0.06, -0.31);

      g.add(grip, receiver, handguard, barrel, mag, bolt, frontHood);
      ejectPos.set(0.03, 0.032, -0.1);
      muzzlePos.set(0, 0.025, -0.42);
    } else if (id === 'ak47') {
      basePos.set(0.165, -0.108, -0.35);
      this.addTacticalHands(g, 'rifle');

      const woodGrip = makeBox(0.032, 0.09, 0.046, this.woodMat);
      woodGrip.position.set(0, -0.042, 0.01);
      woodGrip.rotation.x = 0.28;

      const trigGuard = makeBox(0.014, 0.022, 0.042, this.darkSteelMat);
      trigGuard.position.set(0, -0.014, -0.04);

      const woodStock = makeBox(0.042, 0.068, 0.18, this.woodMat);
      woodStock.position.set(0, -0.006, 0.13);

      const receiver = makeBox(0.048, 0.062, 0.25, this.gunmetalMat);
      receiver.position.set(0, 0.02, -0.07);

      const dustCover = makeCyl(0.022, 0.022, 0.22, this.darkSteelMat, 10);
      dustCover.position.set(0, 0.048, -0.06);

      // Shiny chrome bolt carrier
      const bolt = makeBox(0.016, 0.016, 0.065, this.chromeMat);
      bolt.position.set(0.024, 0.032, -0.09);
      bolt.userData.baseZ = -0.09;
      slideOrBolt = bolt;

      const woodHandguard = makeBox(0.046, 0.046, 0.165, this.woodMat);
      woodHandguard.position.set(0, 0.014, -0.27);
      const woodUpper = makeBox(0.034, 0.022, 0.145, this.woodMat);
      woodUpper.position.set(0, 0.044, -0.265);

      const barrel = makeCyl(0.011, 0.011, 0.25, this.gunmetalMat);
      barrel.position.set(0, 0.024, -0.45);
      const muzzleBrake = makeCyl(0.014, 0.012, 0.036, this.chromeMat);
      muzzleBrake.position.set(0, 0.024, -0.575);

      // Banana curved magazine (two-segment curve)
      const magUpper = makeBox(0.028, 0.09, 0.056, this.darkSteelMat);
      magUpper.position.set(0, -0.055, -0.14);
      magUpper.rotation.x = -0.18;
      const magLower = makeBox(0.028, 0.095, 0.054, this.gunmetalMat);
      magLower.position.set(0, -0.13, -0.175);
      magLower.rotation.x = -0.46;

      const frontSight = makeBox(0.014, 0.032, 0.016, this.darkSteelMat);
      frontSight.position.set(0, 0.048, -0.52);

      g.add(
        woodGrip,
        trigGuard,
        woodStock,
        receiver,
        dustCover,
        bolt,
        woodHandguard,
        woodUpper,
        barrel,
        muzzleBrake,
        magUpper,
        magLower,
        frontSight
      );
      ejectPos.set(0.032, 0.035, -0.09);
      muzzlePos.set(0, 0.024, -0.59);
    } else if (id === 'm4a1') {
      basePos.set(0.165, -0.108, -0.35);
      this.addTacticalHands(g, 'rifle');

      const grip = makeBox(0.032, 0.088, 0.044, this.polymerMat);
      grip.position.set(0, -0.04, 0.01);
      grip.rotation.x = 0.26;

      const trigGuard = makeBox(0.014, 0.022, 0.042, this.polymerMat);
      trigGuard.position.set(0, -0.014, -0.04);

      const stock = makeBox(0.042, 0.068, 0.17, this.polymerMat);
      stock.position.set(0, 0.005, 0.13);

      const receiver = makeBox(0.048, 0.062, 0.24, this.gunmetalMat);
      receiver.position.set(0, 0.022, -0.07);

      const carryHandle = makeBox(0.028, 0.03, 0.15, this.darkSteelMat);
      carryHandle.position.set(0, 0.066, -0.05);

      const bolt = makeBox(0.012, 0.016, 0.055, this.chromeMat);
      bolt.position.set(0.023, 0.028, -0.08);
      bolt.userData.baseZ = -0.08;
      slideOrBolt = bolt;

      const handguard = makeCyl(0.026, 0.026, 0.175, this.polymerMat, 10);
      handguard.position.set(0, 0.022, -0.265);
      const topRail = makeBox(0.022, 0.01, 0.17, this.gunmetalMat);
      topRail.position.set(0, 0.048, -0.265);

      const barrel = makeCyl(0.01, 0.01, 0.18, this.gunmetalMat);
      barrel.position.set(0, 0.026, -0.43);

      const mag = makeBox(0.026, 0.145, 0.052, this.gunmetalMat);
      mag.position.set(0, -0.082, -0.115);
      mag.rotation.x = -0.14;

      const frontSight = makeBox(0.014, 0.042, 0.024, this.darkSteelMat);
      frontSight.position.set(0, 0.055, -0.37);

      const sup = makeCyl(0.018, 0.018, 0.18, this.gunmetalMat);
      sup.position.set(0, 0.026, -0.57);
      silencer = sup;

      g.add(
        grip,
        trigGuard,
        stock,
        receiver,
        carryHandle,
        bolt,
        handguard,
        topRail,
        barrel,
        mag,
        frontSight,
        sup
      );
      ejectPos.set(0.032, 0.032, -0.08);
      muzzlePos.set(0, 0.026, -0.64);
    } else if (id === 'awp') {
      basePos.set(0.165, -0.112, -0.36);
      this.addTacticalHands(g, 'rifle');

      const chassis = makeBox(0.052, 0.068, 0.36, this.oliveChassisMat);
      chassis.position.set(0, 0.012, -0.08);

      const cheekRest = makeBox(0.044, 0.024, 0.13, this.polymerMat);
      cheekRest.position.set(0, 0.048, 0.08);

      const barrel = makeCyl(0.013, 0.015, 0.44, this.gunmetalMat);
      barrel.position.set(0, 0.032, -0.45);

      const muzzleBrake = makeBox(0.032, 0.028, 0.055, this.chromeMat);
      muzzleBrake.position.set(0, 0.032, -0.67);

      const scopeMount = makeBox(0.03, 0.022, 0.14, this.gunmetalMat);
      scopeMount.position.set(0, 0.054, -0.11);

      const scopeTube = makeCyl(0.019, 0.019, 0.24, this.darkSteelMat, 14);
      scopeTube.position.set(0, 0.078, -0.12);

      const turretTop = makeCyl(0.008, 0.008, 0.016, this.brassMat, 10);
      turretTop.rotation.x = 0;
      turretTop.position.set(0, 0.1, -0.12);

      const scopeBell = makeCyl(0.026, 0.019, 0.065, this.darkSteelMat, 14);
      scopeBell.position.set(0, 0.078, -0.255);

      const scopeEye = makeCyl(0.022, 0.019, 0.05, this.darkSteelMat, 14);
      scopeEye.position.set(0, 0.078, 0.015);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 12), this.scopeGlassMat);
      lens.position.set(0, 0.078, 0.041);

      const boltKnob = makeBox(0.028, 0.012, 0.025, this.chromeMat);
      boltKnob.position.set(0.034, 0.038, -0.03);
      boltKnob.userData.baseZ = -0.03;
      slideOrBolt = boltKnob;

      const mag = makeBox(0.032, 0.065, 0.065, this.polymerMat);
      mag.position.set(0, -0.038, -0.12);

      g.add(
        chassis,
        cheekRest,
        barrel,
        muzzleBrake,
        scopeMount,
        scopeTube,
        turretTop,
        scopeBell,
        scopeEye,
        lens,
        boltKnob,
        mag
      );
      ejectPos.set(0.034, 0.038, -0.07);
      muzzlePos.set(0, 0.032, -0.71);
    } else if (id === 'c4') {
      basePos.set(0.11, -0.105, -0.30);
      this.addTacticalHands(g, 'utility');

      const pack = makeBox(0.14, 0.065, 0.175, this.oliveChassisMat);
      pack.position.set(-0.02, 0.0, -0.08);
      const pad = makeBox(0.068, 0.014, 0.085, this.polymerMat);
      pad.position.set(-0.02, 0.036, -0.065);
      const screen = makeBox(0.062, 0.012, 0.034, this.sightDotMat);
      screen.position.set(-0.02, 0.038, -0.125);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.01, 8, 8),
        this.c4LedMat
      );
      led.position.set(0.025, 0.042, -0.13);
      c4Led = led;
      g.add(pack, pad, screen, led);
      muzzlePos.set(0, 0, -0.2);
    } else {
      basePos.set(0.13, -0.105, -0.30);
      this.addTacticalHands(g, 'utility');
      const bodyMat =
        id === 'hegrenade'
          ? this.oliveChassisMat
          : id === 'flashbang'
            ? this.chromeMat
            : this.gunmetalMat;
      const body =
        id === 'hegrenade'
          ? new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), bodyMat)
          : makeCyl(0.031, 0.031, 0.115, bodyMat, 12);
      if (id !== 'hegrenade') body.rotation.x = 0;
      body.position.set(0, 0.01, -0.08);
      const lever = makeBox(0.014, 0.048, 0.012, this.darkSteelMat);
      lever.position.set(0.026, 0.038, -0.08);
      g.add(body, lever);
      muzzlePos.set(0, 0.02, -0.14);
    }

    return { group: g, silencer, slideOrBolt, c4Led, basePos, muzzlePos, ejectPos };
  }
}

export function buildThirdPersonWeaponMesh(weaponId: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x3b4148, metalness: 0.7, roughness: 0.4 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a4c25, roughness: 0.7 });
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x4b5f3d, roughness: 0.7 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd2, metalness: 0.85, roughness: 0.25 });

  if (weaponId === 'knife') {
    const blade = makeBox(0.022, 0.035, 0.24, chromeMat);
    blade.position.z = -0.14;
    g.add(blade);
  } else if (weaponId === 'usp' || weaponId === 'glock' || weaponId === 'deagle') {
    const p = makeBox(0.042, 0.072, 0.23, weaponId === 'deagle' ? chromeMat : metalMat);
    p.position.z = -0.12;
    g.add(p);
  } else if (weaponId === 'awp') {
    const body = makeBox(0.06, 0.09, 0.66, oliveMat);
    body.position.z = -0.26;
    const barrel = makeCyl(0.014, 0.014, 0.46, metalMat, 8);
    barrel.position.set(0, 0.02, -0.68);
    const scope = makeCyl(0.018, 0.018, 0.24, metalMat, 8);
    scope.position.set(0, 0.07, -0.26);
    g.add(body, barrel, scope);
  } else if (weaponId === 'c4') {
    const c4 = makeBox(0.18, 0.09, 0.22, oliveMat);
    c4.position.z = -0.1;
    g.add(c4);
  } else if (weaponId === 'ak47') {
    const stock = makeBox(0.052, 0.08, 0.22, woodMat);
    stock.position.z = -0.02;
    const body = makeBox(0.055, 0.085, 0.34, metalMat);
    body.position.z = -0.25;
    const guard = makeBox(0.05, 0.065, 0.18, woodMat);
    guard.position.z = -0.44;
    const barrel = makeCyl(0.012, 0.012, 0.28, metalMat, 8);
    barrel.position.set(0, 0.015, -0.58);
    const mag = makeBox(0.03, 0.14, 0.05, metalMat);
    mag.position.set(0, -0.08, -0.28);
    mag.rotation.x = -0.25;
    g.add(stock, body, guard, barrel, mag);
  } else {
    const body = makeBox(0.055, 0.085, 0.52, metalMat);
    body.position.z = -0.24;
    const barrel = makeCyl(0.013, 0.013, 0.28, metalMat, 8);
    barrel.position.set(0, 0.015, -0.54);
    const mag = makeBox(0.028, 0.12, 0.048, metalMat);
    mag.position.set(0, -0.07, -0.25);
    g.add(body, barrel, mag);
  }
  return g;
}
