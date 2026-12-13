import * as THREE from 'three';
import {
  ActorState,
  GrenadeProjectile,
  ImpactEffect,
  MapDefinition,
  SmokeCloud,
  WeaponId,
} from '@cs16/shared';
import { buildProceduralTextures, MaterialTextureSet } from './proceduralTextures';
import { buildThirdPersonWeaponMesh, FirstPersonViewmodel } from './viewmodel';

interface ActorRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armR: THREE.Group;
  weaponId?: WeaponId;
  weaponMesh?: THREE.Group;
  walkPhase: number;
  crouchBlend: number;
  deathBlend: number;
  wasAlive: boolean;
}

interface TransientFx {
  obj: THREE.Object3D;
  vel?: THREE.Vector3;
  age: number;
  maxAge: number;
  kind: 'tracer' | 'spark' | 'blood' | 'decal' | 'explosion' | 'light';
  initialScale?: number;
}

function createTiledBoxMaterial(
  baseTex: THREE.CanvasTexture,
  w: number,
  h: number,
  d: number,
  tileSize = 3.0,
  tint = 0xffffff
): THREE.MeshLambertMaterial[] {
  const faceDims: Array<[number, number]> = [
    [d, h], // +X
    [d, h], // -X
    [w, d], // +Y
    [w, d], // -Y
    [w, h], // +Z
    [w, h], // -Z
  ];
  return faceDims.map(([u, v]) => {
    const tex = baseTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, u / tileSize), Math.max(1, v / tileSize));
    return new THREE.MeshLambertMaterial({ map: tex, color: tint });
  });
}

export class ArenaRenderer {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private textures: MaterialTextureSet;

  // Viewmodel pass
  private vmScene: THREE.Scene;
  private vmCamera: THREE.PerspectiveCamera;
  private viewmodel: FirstPersonViewmodel;

  // Dynamic world objects
  private actorRigs = new Map<string, ActorRig>();
  private grenadeMeshes = new Map<string, THREE.Mesh>();
  private smokeGroups = new Map<string, THREE.Group>();
  private fxList: TransientFx[] = [];
  private decalCount = 0;

  private bombGroup: THREE.Group;
  private bombLed: THREE.Mesh;
  private bombLight: THREE.PointLight;
  private floorPlatforms: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; maxY: number }> = [];

  // Player state tracking for smooth camera & automatic fire/reload detection
  private lastFrameTime = performance.now();
  private smoothEyeHeight = 1.65;
  private playerPos = new THREE.Vector3(0, 1.65, 0);
  private playerForward = new THREE.Vector3(0, 0, -1);
  private lastTrackedAmmo: number | null = null;
  private lastTrackedShotAt = 0;
  private lastTrackedNextFire = 0;
  private lastTrackedSlot: number | null = null;
  private lastTrackedReloadUntil = 0;
  private reloadTimer = 0;
  private lastTrackedFlashUntil = 0;
  private flashRemaining = 0;
  private flashDuration = 1;
  private playerSpeed = 0;
  private playerGrounded = true;
  private currentScopeLevel: 0 | 1 | 2 = 0;

  // Lightweight scope + flash overlay
  private overlayEl: HTMLDivElement | null = null;
  private scopeEl: HTMLDivElement | null = null;
  private flashEl: HTMLDivElement | null = null;

  constructor(canvas: HTMLCanvasElement, map: MapDefinition) {
    this.textures = buildProceduralTextures();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc9b897);
    this.scene.fog = new THREE.Fog(0xd2c09e, 52, 155);

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(75, w / h, 0.08, 280);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;

    // Viewmodel scene & camera (no wall clipping!)
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(62, w / h, 0.02, 4);
    this.vmScene.add(new THREE.HemisphereLight(0xfff4dc, 0x6a5a44, 1.25));
    const vmSun = new THREE.DirectionalLight(0xfff0d4, 1.1);
    vmSun.position.set(1.5, 3, 2);
    this.vmScene.add(vmSun);
    this.viewmodel = new FirstPersonViewmodel();
    this.vmScene.add(this.viewmodel.root);

    // Sky Dome
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(195, 24, 16),
      new THREE.MeshBasicMaterial({ map: this.textures.sky, side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);

    // Lighting
    const hemi = new THREE.HemisphereLight(0xfff6e2, 0x7c6648, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d4, 1.25);
    sun.position.set(38, 68, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 170;
    sun.shadow.camera.left = -64;
    sun.shadow.camera.right = 64;
    sun.shadow.camera.top = 68;
    sun.shadow.camera.bottom = -68;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    // Ground plane
    const groundTex = this.textures.sand.clone();
    groundTex.needsUpdate = true;
    groundTex.repeat.set(32, 32);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 150),
      new THREE.MeshLambertMaterial({ map: groundTex })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Map geometry
    this.buildMapGeometry(map);

    // C4 Bomb on ground
    this.bombGroup = new THREE.Group();
    const bombPack = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.14, 0.24),
      new THREE.MeshLambertMaterial({ color: 0x3b4431 })
    );
    const keypad = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.02, 0.14),
      new THREE.MeshLambertMaterial({ color: 0x1c1e21 })
    );
    keypad.position.set(-0.04, 0.075, 0);
    this.bombLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2222 })
    );
    this.bombLed.position.set(0.08, 0.085, -0.04);
    this.bombLight = new THREE.PointLight(0xff2222, 0, 5);
    this.bombLight.position.set(0.08, 0.22, -0.04);
    this.bombGroup.add(bombPack, keypad, this.bombLed, this.bombLight);
    this.bombGroup.visible = false;
    this.scene.add(this.bombGroup);

    this.mountOverlays(canvas);
    window.addEventListener('resize', this.handleResize);
  }

  private buildMapGeometry(map: MapDefinition): void {
    for (const box of map.colliders) {
      const w = box.maxX - box.minX;
      const h = box.maxY - box.minY;
      const d = box.maxZ - box.minZ;
      const matKey = box.material ?? 'sand_wall';

      let tex = this.textures.sand_wall;
      let tile = 3.2;
      let tint = 0xffffff;
      if (matKey === 'sand') {
        tex = this.textures.sand;
        tile = 3.5;
        this.floorPlatforms.push({
          minX: box.minX,
          maxX: box.maxX,
          minZ: box.minZ,
          maxZ: box.maxZ,
          maxY: box.maxY,
        });
      } else if (matKey === 'crate_wood') {
        tex = this.textures.crate_wood;
        tile = Math.max(1.5, Math.min(w, h, d));
      } else if (matKey === 'crate_metal') {
        tex = this.textures.crate_metal;
        tile = Math.max(1.5, Math.min(w, h, d));
      } else if (matKey === 'door_metal') {
        tex = this.textures.door_metal;
        tile = 3.2;
      } else if (matKey === 'concrete') {
        tex = this.textures.concrete;
        tile = 3.5;
      } else if (matKey === 'brick') {
        tex = this.textures.brick;
        tile = 2.8;
        tint = 0xe8dfd5;
      }

      const materials = createTiledBoxMaterial(tex, w, h, d, tile, tint);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materials);
      mesh.position.set((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2);
      mesh.castShadow = h > 0.35;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // Bomb site A / B ground markings
    for (const site of map.bombSites) {
      const decalTex = site.id === 'A' ? this.textures.siteA : this.textures.siteB;
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(6.5, 6.5),
        new THREE.MeshBasicMaterial({
          map: decalTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(site.center.x, site.center.y + 0.02, site.center.z);
      this.scene.add(decal);
    }
  }

  private mountOverlays(canvas: HTMLCanvasElement): void {
    const parent = canvas.parentElement ?? document.body;
    const container = document.createElement('div');
    container.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden;';

    // AWP Sniper Scope Overlay
    const scope = document.createElement('div');
    scope.style.cssText = 'position:absolute;inset:0;display:none;';
    scope.innerHTML = `
      <div style="position:absolute;inset:0;background:radial-gradient(circle at center, transparent 34%, rgba(0,0,0,0.97) 35.2%);"></div>
      <div style="position:absolute;left:0;right:0;top:50%;height:1.5px;background:rgba(10,10,10,0.92);transform:translateY(-50%);"></div>
      <div style="position:absolute;top:0;bottom:0;left:50%;width:1.5px;background:rgba(10,10,10,0.92);transform:translateX(-50%);"></div>
      <div style="position:absolute;left:50%;top:50%;width:5px;height:5px;border-radius:50%;background:#ff2e2e;transform:translate(-50%,-50%);box-shadow:0 0 4px #ff2e2e;"></div>
    `;

    // Flashbang white screen overlay
    const flash = document.createElement('div');
    flash.style.cssText =
      'position:absolute;inset:0;background:#ffffff;opacity:0;pointer-events:none;';

    container.appendChild(scope);
    container.appendChild(flash);
    parent.appendChild(container);
    this.overlayEl = container;
    this.scopeEl = scope;
    this.flashEl = flash;
  }

  private handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h;
    this.vmCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  spawnImpact(fx: ImpactEffect): void {
    const pos = new THREE.Vector3(fx.position.x, fx.position.y, fx.position.z);
    const normal = new THREE.Vector3(fx.normal.x, fx.normal.y, fx.normal.z).normalize();

    if (fx.kind === 'muzzle') {
      this.viewmodel.triggerFire();
      const light = new THREE.PointLight(0xffb84d, 2.2, 6);
      light.position.copy(pos);
      this.scene.add(light);
      this.fxList.push({ obj: light, age: 0, maxAge: 0.05, kind: 'light' });
      return;
    }

    if (fx.kind === 'tracer') {
      const start = fx.from
        ? new THREE.Vector3(fx.from.x, fx.from.y, fx.from.z)
        : this.playerPos.clone().addScaledVector(this.playerForward, 0.5).add(new THREE.Vector3(0, -0.08, 0));
      const diff = pos.clone().sub(start);
      const len = diff.length();
      if (len > 0.3) {
        const geo = new THREE.CylinderGeometry(0.012, 0.012, Math.min(len, 45), 4);
        geo.rotateX(Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          color: 0xffe484,
          transparent: true,
          opacity: 0.85,
        });
        const beam = new THREE.Mesh(geo, mat);
        const segLen = Math.min(len, 45);
        beam.position.copy(start).addScaledVector(diff.normalize(), segLen * 0.5);
        beam.lookAt(pos);
        this.scene.add(beam);
        this.fxList.push({ obj: beam, age: 0, maxAge: 0.075, kind: 'tracer' });
      }
      return;
    }

    if (fx.kind === 'wall') {
      // Persistent-then-fading bullet hole decal
      if (this.decalCount < 85) {
        const decal = new THREE.Mesh(
          new THREE.CircleGeometry(0.055, 7),
          new THREE.MeshBasicMaterial({
            color: 0x161412,
            transparent: true,
            opacity: 0.88,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
          })
        );
        decal.position.copy(pos).addScaledVector(normal, 0.012);
        decal.lookAt(pos.clone().add(normal));
        this.scene.add(decal);
        this.decalCount++;
        this.fxList.push({ obj: decal, age: 0, maxAge: 14, kind: 'decal' });
      }

      // Sparks & sandstone dust puffs
      for (let i = 0; i < 6; i++) {
        const spark = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.04, 0.04),
          new THREE.MeshBasicMaterial({
            color: i < 2 ? 0xffc44d : 0xd5be92,
            transparent: true,
            opacity: 0.9,
          })
        );
        spark.position.copy(pos).addScaledVector(normal, 0.03);
        const vel = normal
          .clone()
          .multiplyScalar(1.8 + Math.random() * 2.5)
          .add(new THREE.Vector3((Math.random() - 0.5) * 2.5, Math.random() * 1.8, (Math.random() - 0.5) * 2.5));
        this.scene.add(spark);
        this.fxList.push({ obj: spark, vel, age: 0, maxAge: 0.28, kind: 'spark' });
      }
      return;
    }

    if (fx.kind === 'blood' || fx.kind === 'headshot') {
      const count = fx.kind === 'headshot' ? 14 : 9;
      for (let i = 0; i < count; i++) {
        const isSpark = fx.kind === 'headshot' && i < 4;
        const p = new THREE.Mesh(
          new THREE.BoxGeometry(isSpark ? 0.045 : 0.065, isSpark ? 0.045 : 0.065, isSpark ? 0.045 : 0.065),
          new THREE.MeshBasicMaterial({
            color: isSpark ? 0xffe26b : 0x9e1111,
            transparent: true,
            opacity: 0.95,
          })
        );
        p.position.copy(pos);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 3.8,
          0.6 + Math.random() * 2.6,
          (Math.random() - 0.5) * 3.8
        );
        this.scene.add(p);
        this.fxList.push({ obj: p, vel, age: 0, maxAge: 0.42, kind: 'blood' });
      }
      return;
    }

    if (fx.kind === 'explosion') {
      const fireball = new THREE.Mesh(
        new THREE.SphereGeometry(0.6, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xff7b1c, transparent: true, opacity: 0.9 })
      );
      fireball.position.copy(pos);
      this.scene.add(fireball);
      this.fxList.push({ obj: fireball, age: 0, maxAge: 0.55, kind: 'explosion', initialScale: 0.6 });

      const light = new THREE.PointLight(0xff8424, 6, 18);
      light.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0));
      this.scene.add(light);
      this.fxList.push({ obj: light, age: 0, maxAge: 0.35, kind: 'light' });

      for (let i = 0; i < 16; i++) {
        const debris = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.14, 0.14),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x3b332b : 0xff9f38, transparent: true, opacity: 0.9 })
        );
        debris.position.copy(pos);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          3 + Math.random() * 7,
          (Math.random() - 0.5) * 10
        );
        this.scene.add(debris);
        this.fxList.push({ obj: debris, vel, age: 0, maxAge: 0.75, kind: 'spark' });
      }
      return;
    }

    if (fx.kind === 'flash') {
      const flashSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
      );
      flashSphere.position.copy(pos);
      this.scene.add(flashSphere);
      this.fxList.push({ obj: flashSphere, age: 0, maxAge: 0.25, kind: 'explosion', initialScale: 0.5 });

      // Check proximity & view cone for local flash blind fallback
      const toFlash = pos.clone().sub(this.playerPos);
      const dist = toFlash.length();
      if (dist < 18) {
        const facing = toFlash.normalize().dot(this.playerForward);
        if (facing > 0.15 || dist < 4.5) {
          const strength = Math.max(0.35, (1 - dist / 18) * (facing > 0.15 ? 1 : 0.6));
          this.triggerFlashBlind(strength * 2.8);
        }
      }
    }
  }

  private triggerFlashBlind(durationSec: number): void {
    const dur = Math.min(4.5, Math.max(0.4, durationSec));
    if (dur > this.flashRemaining) {
      this.flashRemaining = dur;
      this.flashDuration = dur;
    }
  }

  syncActors(
    actors: ActorState[],
    playerId: string,
    scopeLevel: 0 | 1 | 2,
    bombPos: { x: number; y: number; z: number } | null
  ): void {
    this.currentScopeLevel = scopeLevel;
    const targetFov = scopeLevel === 2 ? 18 : scopeLevel === 1 ? 42 : 75;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.scopeEl) {
      this.scopeEl.style.display = scopeLevel > 0 ? 'block' : 'none';
    }

    const player = actors.find((a) => a.id === playerId) ?? actors.find((a) => a.isPlayer);
    if (player) {
      const targetEye = player.crouching ? 1.15 : 1.65;
      this.smoothEyeHeight = THREE.MathUtils.lerp(this.smoothEyeHeight, targetEye, 0.28);
      this.camera.position.set(
        player.position.x,
        player.position.y + this.smoothEyeHeight,
        player.position.z
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = player.yaw;
      this.camera.rotation.x = player.pitch;

      this.playerPos.copy(this.camera.position);
      this.playerForward.set(0, 0, -1).applyEuler(this.camera.rotation);
      this.playerSpeed = Math.hypot(player.velocity.x, player.velocity.z);
      this.playerGrounded = player.grounded;

      // Automatic shot & reload detection from ActorState
      const activeWeapon = player.weapons[player.activeSlot];
      if (this.lastTrackedSlot !== player.activeSlot) {
        this.lastTrackedSlot = player.activeSlot;
        this.lastTrackedAmmo = activeWeapon?.ammoInMag ?? null;
      } else if (activeWeapon) {
        const ammoDropped =
          this.lastTrackedAmmo !== null && activeWeapon.ammoInMag < this.lastTrackedAmmo;
        const shotTimestampChanged =
          (player.lastShotAt > 0 && player.lastShotAt !== this.lastTrackedShotAt) ||
          (player.nextFireAt > this.lastTrackedNextFire && player.nextFireAt > 0);
        if (ammoDropped || shotTimestampChanged) {
          this.viewmodel.triggerFire();
        }
        this.lastTrackedAmmo = activeWeapon.ammoInMag;
      }
      this.lastTrackedShotAt = player.lastShotAt;
      this.lastTrackedNextFire = player.nextFireAt;

      if (player.reloadingUntil > this.lastTrackedReloadUntil) {
        this.reloadTimer = Math.max(1.2, player.reloadingUntil - Math.max(this.lastTrackedReloadUntil, 0));
        // Clamp reasonable reload duration
        this.reloadTimer = Math.min(3.4, this.reloadTimer);
      } else if (player.reloadingUntil === 0) {
        this.reloadTimer = 0;
      }
      this.lastTrackedReloadUntil = player.reloadingUntil;

      if (player.flashBlindUntil > this.lastTrackedFlashUntil) {
        const delta = player.flashBlindUntil - Math.max(this.lastTrackedFlashUntil, 0);
        if (delta > 0.05 && delta < 12) {
          this.triggerFlashBlind(delta);
        }
      }
      this.lastTrackedFlashUntil = player.flashBlindUntil;

      if (!player.alive) {
        this.viewmodel.setWeapon(undefined);
      }
    }

    // Sync non-player character rigs
    const seenIds = new Set<string>();
    for (const actor of actors) {
      if (player && actor.id === player.id) continue;
      seenIds.add(actor.id);

      let rig = this.actorRigs.get(actor.id);
      if (!rig) {
        rig = this.createActorRig(actor.team);
        this.scene.add(rig.root);
        this.actorRigs.set(actor.id, rig);
      }

      rig.root.position.set(actor.position.x, actor.position.y, actor.position.z);
      rig.root.rotation.y = actor.yaw;

      // Third-person weapon sync
      const wId = actor.weapons[actor.activeSlot]?.id;
      if (wId !== rig.weaponId) {
        rig.weaponId = wId;
        if (rig.weaponMesh) {
          rig.armR.remove(rig.weaponMesh);
          rig.weaponMesh = undefined;
        }
        if (wId) {
          const wm = buildThirdPersonWeaponMesh(wId);
          wm.position.set(0, -0.05, -0.18);
          rig.armR.add(wm);
          rig.weaponMesh = wm;
        }
      }

      // Respawn reset vs death topple
      if (actor.alive) {
        if (!rig.wasAlive) {
          rig.deathBlend = 0;
        }
        rig.wasAlive = true;
        rig.root.visible = true;
        rig.root.rotation.x = 0;

        rig.crouchBlend = THREE.MathUtils.lerp(rig.crouchBlend, actor.crouching ? 1 : 0, 0.25);
        const crouchDrop = rig.crouchBlend * 0.44;
        rig.bodyGroup.position.y = -crouchDrop;
        rig.headGroup.position.y = 1.62 - crouchDrop * 1.1;

        const speed = Math.hypot(actor.velocity.x, actor.velocity.z);
        if (actor.grounded && speed > 0.4) {
          rig.walkPhase += 0.16 * Math.min(1.5, speed / 5);
          const swing = Math.sin(rig.walkPhase) * 0.42;
          rig.legL.rotation.x = swing;
          rig.legR.rotation.x = -swing;
        } else {
          rig.legL.rotation.x = THREE.MathUtils.lerp(rig.legL.rotation.x, 0, 0.2);
          rig.legR.rotation.x = THREE.MathUtils.lerp(rig.legR.rotation.x, 0, 0.2);
        }
        rig.armR.rotation.x = actor.pitch * 0.65;
      } else {
        rig.wasAlive = false;
        rig.deathBlend = Math.min(1, rig.deathBlend + 0.08);
        rig.root.rotation.x = -rig.deathBlend * (Math.PI * 0.48);
        rig.root.position.y = actor.position.y + rig.deathBlend * 0.18;
      }
    }

    for (const [id, rig] of this.actorRigs) {
      if (!seenIds.has(id)) {
        this.scene.remove(rig.root);
        this.actorRigs.delete(id);
      }
    }

    // Bomb on ground + blinking LED (ensure bomb rests visibly on top of elevated site decks)
    if (bombPos) {
      let surfaceY = bombPos.y;
      for (const p of this.floorPlatforms) {
        if (bombPos.x >= p.minX && bombPos.x <= p.maxX && bombPos.z >= p.minZ && bombPos.z <= p.maxZ) {
          if (p.maxY > surfaceY) surfaceY = p.maxY;
        }
      }
      this.bombGroup.visible = true;
      this.bombGroup.position.set(bombPos.x, surfaceY + 0.07, bombPos.z);
    } else {
      this.bombGroup.visible = false;
      this.bombLight.intensity = 0;
    }
  }

  private createActorRig(team: 'CT' | 'T'): ActorRig {
    const root = new THREE.Group();
    const isCT = team === 'CT';

    const uniformColor = isCT ? 0x2a4569 : 0x8e724d;
    const vestColor = isCT ? 0x1d2b3c : 0x544432;
    const pantsColor = isCT ? 0x223247 : 0x5c4f3b;
    const skinColor = 0xd6ad88;

    const legGeo = new THREE.BoxGeometry(0.18, 0.68, 0.2);
    const legMat = new THREE.MeshLambertMaterial({ color: pantsColor });
    const legL = new THREE.Mesh(legGeo, legMat);
    legL.position.set(-0.12, 0.34, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, legMat);
    legR.position.set(0.12, 0.34, 0);
    legR.castShadow = true;
    root.add(legL, legR);

    const bodyGroup = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.72, 0.28),
      new THREE.MeshLambertMaterial({ color: uniformColor })
    );
    torso.position.y = 1.04;
    torso.castShadow = true;

    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.49, 0.48, 0.31),
      new THREE.MeshLambertMaterial({ color: vestColor })
    );
    vest.position.y = 1.1;

    const armL = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.52, 0.14),
      new THREE.MeshLambertMaterial({ color: uniformColor })
    );
    armL.position.set(-0.31, 1.06, -0.06);
    armL.rotation.x = 0.45;

    const armR = new THREE.Group();
    armR.position.set(0.28, 1.24, -0.08);
    const armRMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.16, 0.44),
      new THREE.MeshLambertMaterial({ color: uniformColor })
    );
    armRMesh.position.set(0, -0.05, -0.14);
    armR.add(armRMesh);

    bodyGroup.add(torso, vest, armL, armR);
    root.add(bodyGroup);

    const headGroup = new THREE.Group();
    headGroup.position.y = 1.62;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.3, 0.28),
      new THREE.MeshLambertMaterial({ color: skinColor })
    );
    head.castShadow = true;
    headGroup.add(head);

    if (isCT) {
      // Tactical PASGT helmet + dark visor goggles
      const helmet = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.18, 0.32),
        new THREE.MeshLambertMaterial({ color: 0x1c2b3d })
      );
      helmet.position.y = 0.1;
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.08, 0.05),
        new THREE.MeshLambertMaterial({ color: 0x11161c })
      );
      visor.position.set(0, 0.04, -0.15);
      headGroup.add(helmet, visor);
    } else {
      // Desert headwrap / red bandana
      const wrap = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.13, 0.3),
        new THREE.MeshLambertMaterial({ color: 0x8f2d24 })
      );
      wrap.position.y = 0.09;
      const mask = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, 0.1, 0.29),
        new THREE.MeshLambertMaterial({ color: 0x3b3228 })
      );
      mask.position.y = -0.07;
      headGroup.add(wrap, mask);
    }

    root.add(headGroup);

    return {
      root,
      bodyGroup,
      headGroup,
      legL,
      legR,
      armR,
      walkPhase: 0,
      crouchBlend: 0,
      deathBlend: 0,
      wasAlive: true,
    };
  }

  syncGrenadesAndSmokes(grenades: GrenadeProjectile[], smokes: SmokeCloud[]): void {
    const activeG = new Set<string>();
    for (const g of grenades) {
      if (g.detonated) continue;
      activeG.add(g.id);
      let mesh = this.grenadeMeshes.get(g.id);
      if (!mesh) {
        const col =
          g.kind === 'hegrenade' ? 0x3b4d32 : g.kind === 'flashbang' ? 0xc0c8cf : 0x5c666d;
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 10),
          new THREE.MeshLambertMaterial({ color: col })
        );
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.grenadeMeshes.set(g.id, mesh);
      }
      mesh.position.set(g.position.x, g.position.y, g.position.z);
    }
    for (const [id, mesh] of this.grenadeMeshes) {
      if (!activeG.has(id)) {
        this.scene.remove(mesh);
        this.grenadeMeshes.delete(id);
      }
    }

    const activeS = new Set<string>();
    for (const s of smokes) {
      activeS.add(s.id);
      let group = this.smokeGroups.get(s.id);
      if (!group) {
        group = new THREE.Group();
        const puffOffsets = [
          [0, 1.0, 0, 1.0],
          [0.9, 1.4, 0.5, 0.78],
          [-0.9, 1.3, -0.5, 0.78],
          [0.4, 1.8, -0.8, 0.72],
          [-0.6, 0.8, 0.8, 0.75],
        ];
        for (const [ox, oy, oz, scale] of puffOffsets) {
          const mat = new THREE.SpriteMaterial({
            map: this.textures.smoke,
            color: 0xd4d9dd,
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
          });
          const sprite = new THREE.Sprite(mat);
          sprite.position.set(ox * (s.radius * 0.45), oy, oz * (s.radius * 0.45));
          const sz = s.radius * 2.15 * scale;
          sprite.scale.set(sz, sz, 1);
          group.add(sprite);
        }
        this.scene.add(group);
        this.smokeGroups.set(s.id, group);
      }
      group.position.set(s.position.x, s.position.y, s.position.z);
    }
    for (const [id, group] of this.smokeGroups) {
      if (!activeS.has(id)) {
        this.scene.remove(group);
        this.smokeGroups.delete(id);
      }
    }
  }

  setViewmodelWeapon(weaponId: WeaponId | undefined, silenced?: boolean): void {
    this.viewmodel.setWeapon(weaponId, silenced);
  }

  render(): void {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    // Reload tilt update
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      this.viewmodel.setReloading(true);
    } else {
      this.viewmodel.setReloading(false);
    }

    this.viewmodel.update(dt, this.playerSpeed, this.playerGrounded, this.currentScopeLevel > 0);

    // Bomb blinking LED
    if (this.bombGroup.visible) {
      const pulse = Math.sin(now * 0.0085) > 0.15;
      (this.bombLed.material as THREE.MeshBasicMaterial).color.setHex(pulse ? 0xff2626 : 0x3b0808);
      this.bombLight.intensity = pulse ? 2.4 : 0;
    }

    // Flashbang whiteout fade
    if (this.flashEl) {
      if (this.flashRemaining > 0) {
        this.flashRemaining = Math.max(0, this.flashRemaining - dt);
        const ratio = Math.min(1, (this.flashRemaining / Math.max(0.5, this.flashDuration)) * 1.25);
        this.flashEl.style.opacity = String(Math.min(0.96, ratio));
      } else {
        this.flashEl.style.opacity = '0';
      }
    }

    // Update transient effects
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      fx.age += dt;
      if (fx.age >= fx.maxAge) {
        this.scene.remove(fx.obj);
        if (fx.kind === 'decal') this.decalCount = Math.max(0, this.decalCount - 1);
        this.fxList.splice(i, 1);
        continue;
      }
      const t = fx.age / fx.maxAge;
      if (fx.vel) {
        fx.vel.y -= 9.8 * dt;
        fx.obj.position.addScaledVector(fx.vel, dt);
      }
      if (fx.kind === 'explosion') {
        const sc = (fx.initialScale ?? 0.5) + t * 5.2;
        fx.obj.scale.set(sc, sc, sc);
      }
      if (fx.obj instanceof THREE.Mesh && fx.obj.material instanceof THREE.Material) {
        if ('opacity' in fx.obj.material && fx.obj.material.transparent) {
          fx.obj.material.opacity = fx.kind === 'decal' ? Math.max(0, (1 - t) * 0.9) : Math.max(0, 1 - t);
        }
      }
    }

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.vmScene, this.vmCamera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    if (this.overlayEl && this.overlayEl.parentElement) {
      this.overlayEl.parentElement.removeChild(this.overlayEl);
    }
    this.renderer.dispose();
  }
}
