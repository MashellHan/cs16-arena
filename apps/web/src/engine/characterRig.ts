import * as THREE from 'three';
import { ActorState, Team, WeaponId } from '@cs16/shared';
import { buildThirdPersonWeaponMesh } from './viewmodel';

export interface CharacterRigInstance {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  thighL: THREE.Group;
  shinL: THREE.Group;
  thighR: THREE.Group;
  shinR: THREE.Group;
  weaponId?: WeaponId;
  weaponMesh?: THREE.Group;
  walkPhase: number;
  crouchBlend: number;
  deathBlend: number;
  hitFlinch: number;
  recoilFlinch: number;
  lastHp: number;
  lastShotAt: number;
  wasAlive: boolean;
}

export function createCharacterRig(team: Team): CharacterRigInstance {
  const isCT = team === 'CT';
  const root = new THREE.Group();

  const uniformMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x2c4464 : 0x8f7754,
    roughness: 0.85,
    metalness: 0.05,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x1c2736 : 0x4b3f30,
    roughness: 0.78,
    metalness: 0.12,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x243449 : 0x5c4f3b,
    roughness: 0.88,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.75,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd4aa82,
    roughness: 0.78,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x202224,
    roughness: 0.82,
  });

  // Pelvis pivot (center of gravity at y = 0.88 standing)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.88;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.25), pantsMat);
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Legs (thigh -> knee -> shin + boot)
  const makeLeg = (xOffset: number): { thigh: THREE.Group; shin: THREE.Group } => {
    const thigh = new THREE.Group();
    thigh.position.set(xOffset, -0.05, 0);
    const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.18), pantsMat);
    thighMesh.position.y = -0.21;
    thighMesh.castShadow = true;

    // Knee pad
    const kneepad = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.2), bootMat);
    kneepad.position.set(0, -0.4, -0.01);

    const shin = new THREE.Group();
    shin.position.set(0, -0.42, 0);
    const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.36, 0.16), pantsMat);
    shinMesh.position.y = -0.18;
    shinMesh.castShadow = true;

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.24), bootMat);
    boot.position.set(0, -0.38, -0.03);
    boot.castShadow = true;

    shin.add(shinMesh, boot);
    thigh.add(thighMesh, kneepad, shin);
    pelvis.add(thigh);
    return { thigh, shin };
  };

  const legL = makeLeg(-0.12);
  const legR = makeLeg(0.12);

  // Upper torso + tactical vest + pouches + shoulder pads
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  pelvis.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.26), uniformMat);
  chest.position.y = 0.28;
  chest.castShadow = true;

  const plateCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.44, 0.3), vestMat);
  plateCarrier.position.y = 0.3;
  plateCarrier.castShadow = true;

  // Front magazine pouches & back pack
  const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), vestMat);
  pouchL.position.set(-0.11, 0.2, -0.16);
  const pouchR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), vestMat);
  pouchR.position.set(0.11, 0.2, -0.16);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.12), vestMat);
  backpack.position.set(0, 0.32, 0.19);
  torso.add(chest, plateCarrier, pouchL, pouchR, backpack);

  if (isCT) {
    // Radio antenna on CT shoulder
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 6), bootMat);
    antenna.position.set(-0.2, 0.56, 0.14);
    torso.add(antenna);
  } else {
    // Desert scarf collar on T
    const scarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.12, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x9b3127, roughness: 0.9 })
    );
    scarf.position.y = 0.56;
    torso.add(scarf);
  }

  // Head + team-distinct helmet / bandana
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0);
  torso.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.27, 0.25), skinMat);
  head.position.y = 0.13;
  head.castShadow = true;
  headGroup.add(head);

  if (isCT) {
    // PASGT curved-look helmet + visor goggles + balaclava
    const balaclava = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.26), bootMat);
    balaclava.position.y = 0.07;
    const helmet = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.16, 0.31),
      new THREE.MeshStandardMaterial({ color: 0x1d2b3e, roughness: 0.55, metalness: 0.2 })
    );
    helmet.position.set(0, 0.22, 0.01);
    const goggles = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.075, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x14222c, roughness: 0.2, metalness: 0.7 })
    );
    goggles.position.set(0, 0.16, -0.14);
    headGroup.add(balaclava, helmet, goggles);
  } else {
    // Iconic Phoenix / Elite desert bandana + sunglasses + lower mask
    const bandana = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.11, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x9b2d23, roughness: 0.85 })
    );
    bandana.position.y = 0.22;
    const sunglasses = new THREE.Mesh(
      new THREE.BoxGeometry(0.23, 0.055, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.15, metalness: 0.8 })
    );
    sunglasses.position.set(0, 0.15, -0.13);
    const mask = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.1, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x3b3329, roughness: 0.9 })
    );
    mask.position.y = 0.06;
    headGroup.add(bandana, sunglasses, mask);
  }

  // Arms (left support arm + right weapon arm)
  const armL = new THREE.Group();
  armL.position.set(-0.27, 0.48, -0.02);
  const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28, 0.13), uniformMat);
  lUpper.position.set(0, -0.1, -0.06);
  lUpper.rotation.x = 0.75;
  const lForearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.28), uniformMat);
  lForearm.position.set(0.1, -0.17, -0.22);
  lForearm.rotation.y = -0.45;
  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), gloveMat);
  lHand.position.set(0.18, -0.17, -0.34);
  armL.add(lUpper, lForearm, lHand);
  torso.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.26, 0.48, -0.02);
  const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.26, 0.13), uniformMat);
  rUpper.position.set(0, -0.08, -0.08);
  rUpper.rotation.x = 0.9;
  const rForearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.26), uniformMat);
  rForearm.position.set(-0.04, -0.14, -0.2);
  const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), gloveMat);
  rHand.position.set(-0.05, -0.14, -0.3);
  armR.add(rUpper, rForearm, rHand);
  torso.add(armR);

  return {
    root,
    pelvis,
    torso,
    headGroup,
    armL,
    armR,
    thighL: legL.thigh,
    shinL: legL.shin,
    thighR: legR.thigh,
    shinR: legR.shin,
    walkPhase: Math.random() * Math.PI * 2,
    crouchBlend: 0,
    deathBlend: 0,
    hitFlinch: 0,
    recoilFlinch: 0,
    lastHp: 100,
    lastShotAt: 0,
    wasAlive: true,
  };
}

export function disposeObjectTree(obj: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry && !disposedGeos.has(child.geometry)) {
        child.geometry.dispose();
        disposedGeos.add(child.geometry);
      }
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m && !disposedMats.has(m)) {
          m.dispose();
          disposedMats.add(m);
        }
      }
    }
  });
}

export function updateCharacterRig(
  rig: CharacterRigInstance,
  actor: ActorState,
  dt: number
): void {
  rig.root.position.set(actor.position.x, actor.position.y, actor.position.z);
  rig.root.rotation.y = actor.yaw;

  // Weapon swap
  const wId = actor.weapons[actor.activeSlot]?.id;
  if (wId !== rig.weaponId) {
    rig.weaponId = wId;
    if (rig.weaponMesh) {
      rig.armR.remove(rig.weaponMesh);
      disposeObjectTree(rig.weaponMesh);
      rig.weaponMesh = undefined;
    }
    if (wId) {
      const wm = buildThirdPersonWeaponMesh(wId);
      wm.position.set(-0.05, -0.12, -0.32);
      rig.armR.add(wm);
      rig.weaponMesh = wm;
    }
  }

  // Hit flinch & fire recoil detection
  if (actor.alive) {
    if (actor.hp < rig.lastHp) {
      rig.hitFlinch = 1;
    }
    rig.lastHp = actor.hp;

    if (actor.lastShotAt > rig.lastShotAt && actor.lastShotAt > 0) {
      rig.recoilFlinch = 1;
    }
    rig.lastShotAt = actor.lastShotAt;

    rig.hitFlinch = Math.max(0, rig.hitFlinch - dt * 7);
    rig.recoilFlinch = Math.max(0, rig.recoilFlinch - dt * 9);

    if (!rig.wasAlive) {
      rig.deathBlend = 0;
      rig.hitFlinch = 0;
      rig.recoilFlinch = 0;
      rig.lastHp = actor.hp;
      rig.lastShotAt = actor.lastShotAt;
    }
    rig.wasAlive = true;
    rig.root.visible = true;
    rig.root.rotation.x = 0;
    rig.root.rotation.z = 0;

    rig.crouchBlend = THREE.MathUtils.lerp(rig.crouchBlend, actor.crouching ? 1 : 0, 0.25);
    const crouch = rig.crouchBlend;

    const speed = Math.hypot(actor.velocity.x, actor.velocity.z);
    const moving = actor.grounded && speed > 0.35;
    if (moving) {
      rig.walkPhase += dt * (4.5 + speed * 1.45);
    }

    const stride = moving ? Math.sin(rig.walkPhase) * Math.min(0.68, speed * 0.1) : 0;
    const kneeBendL = moving ? Math.max(0, -Math.cos(rig.walkPhase)) * 0.55 : 0;
    const kneeBendR = moving ? Math.max(0, Math.cos(rig.walkPhase)) * 0.55 : 0;

    // Crouch bends hips & knees realistically
    rig.pelvis.position.y = 0.88 - crouch * 0.34 + (moving ? Math.abs(Math.sin(rig.walkPhase)) * 0.03 : 0);

    rig.thighL.rotation.x = stride + crouch * 0.85;
    rig.shinL.rotation.x = -kneeBendL - crouch * 1.15;

    rig.thighR.rotation.x = -stride + crouch * 0.85;
    rig.shinR.rotation.x = -kneeBendR - crouch * 1.15;

    // Torso lean + hit flinch + aim pitch
    rig.torso.rotation.x =
      crouch * 0.18 + (moving ? 0.06 : 0) - rig.hitFlinch * 0.22 - rig.recoilFlinch * 0.05;
    rig.torso.rotation.z = rig.hitFlinch * 0.12;
    rig.headGroup.rotation.x = actor.pitch * 0.55 + rig.hitFlinch * 0.2;

    rig.armR.rotation.x = actor.pitch * 0.72 + rig.recoilFlinch * 0.14;
    rig.armL.rotation.x = actor.pitch * 0.72 + rig.recoilFlinch * 0.1;
    rig.armL.rotation.z = 0;
    rig.armR.rotation.z = 0;
  } else {
    rig.wasAlive = false;
    rig.deathBlend = Math.min(1, rig.deathBlend + dt * 4.5);
    rig.root.rotation.x = -rig.deathBlend * (Math.PI * 0.48);
    rig.root.position.y = actor.position.y + rig.deathBlend * 0.16;
    rig.thighL.rotation.x = rig.deathBlend * 0.25;
    rig.thighR.rotation.x = -rig.deathBlend * 0.2;
    rig.armL.rotation.z = -rig.deathBlend * 0.45;
    rig.armR.rotation.z = rig.deathBlend * 0.45;
  }
}
