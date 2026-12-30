import * as THREE from 'three';
import {
  ActorState,
  GrenadeProjectile,
  ImpactEffect,
  MapDefinition,
  SmokeCloud,
  WEAPON_SPECS,
  WeaponId,
} from '@cs16/shared';
import {
  buildProceduralTextures,
  disposeMaterialTextureSet,
  MaterialTextureSet,
  PbrTexturePair,
} from './proceduralTextures';
import { buildDust2Decor } from './mapDecor';
import { FirstPersonViewmodel } from './viewmodel';
import {
  CharacterRigInstance,
  createCharacterRig,
  updateCharacterRig,
} from './characterRig';

interface TransientFx {
  obj: THREE.Object3D;
  vel?: THREE.Vector3;
  rotVel?: THREE.Vector3;
  age: number;
  maxAge: number;
  kind: 'tracer' | 'spark' | 'blood' | 'decal' | 'explosion' | 'light' | 'shell';
  initialScale?: number;
  inVmScene?: boolean;
}

export const MAX_TRANSIENT_FX = 220;

export function computeReloadAnimDuration(weaponId: WeaponId | undefined): number {
  const sec = weaponId ? WEAPON_SPECS[weaponId]?.reloadTimeSec : undefined;
  return sec && Number.isFinite(sec) && sec > 0 ? sec : 2.2;
}

export function enforceFxBudget<T>(
  list: T[],
  maxItems: number,
  onEvict: (item: T) => void
): number {
  let evicted = 0;
  while (list.length >= maxItems && list.length > 0) {
    const oldest = list.shift();
    if (oldest !== undefined) {
      onEvict(oldest);
      evicted++;
    }
  }
  return evicted;
}

export function disposeTransientObject(
  obj: THREE.Object3D,
  sharedGeometries: ReadonlySet<THREE.BufferGeometry> = new Set(),
  sharedMaterials: ReadonlySet<THREE.Material> = new Set()
): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry && !sharedGeometries.has(child.geometry)) {
        child.geometry.dispose();
      }
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m && !sharedMaterials.has(m)) {
          m.dispose();
        }
      }
    } else if (child instanceof THREE.Sprite) {
      if (child.material && !sharedMaterials.has(child.material)) {
        child.material.dispose();
      }
    }
  });
}

function createTiledPbrBoxMaterials(
  pair: PbrTexturePair,
  w: number,
  h: number,
  d: number,
  tileSize = 3.2,
  roughness = 0.88,
  metalness = 0.04,
  tint = 0xffffff
): THREE.MeshStandardMaterial[] {
  const faceDims: Array<[number, number]> = [
    [d, h], // +X
    [d, h], // -X
    [w, d], // +Y
    [w, d], // -Y
    [w, h], // +Z
    [w, h], // -Z
  ];
  return faceDims.map(([u, v]) => {
    const map = pair.map.clone();
    map.needsUpdate = true;
    map.repeat.set(Math.max(1, u / tileSize), Math.max(1, v / tileSize));

    const normalMap = pair.normalMap.clone();
    normalMap.needsUpdate = true;
    normalMap.repeat.set(Math.max(1, u / tileSize), Math.max(1, v / tileSize));

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness,
      metalness,
      color: tint,
    });
  });
}

export class ArenaRenderer {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private textures: MaterialTextureSet;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private ownedTextures = new Set<THREE.Texture>();

  // Viewmodel pass (prevents any wall clipping)
  private vmScene: THREE.Scene;
  private vmCamera: THREE.PerspectiveCamera;
  private viewmodel: FirstPersonViewmodel;
  private shellGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.022, 6);
  private shellMat = new THREE.MeshStandardMaterial({
    color: 0xd9a844,
    metalness: 0.88,
    roughness: 0.22,
  });
  private sharedGeos = new Set<THREE.BufferGeometry>();
  private sharedMats = new Set<THREE.Material>();

  // Dynamic world objects
  private actorRigs = new Map<string, CharacterRigInstance>();
  private grenadeMeshes = new Map<string, THREE.Mesh>();
  private smokeGroups = new Map<string, THREE.Group>();
  private fxList: TransientFx[] = [];
  private decalCount = 0;

  private bombGroup: THREE.Group;
  private bombLed: THREE.Mesh;
  private bombLight: THREE.PointLight;
  private floorPlatforms: Array<{
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    maxY: number;
  }> = [];

  // Player tracking
  private lastFrameTime = performance.now();
  private smoothEyeHeight = 1.65;
  private playerId = 'player';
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

  // Overlay
  private overlayEl: HTMLDivElement | null = null;
  private scopeEl: HTMLDivElement | null = null;
  private flashEl: HTMLDivElement | null = null;

  constructor(canvas: HTMLCanvasElement, map: MapDefinition) {
    this.textures = buildProceduralTextures();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd2bf9b);
    this.scene.fog = new THREE.Fog(0xd8c49e, 58, 175);

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(75, w / h, 0.08, 300);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.autoClear = false;

    // Viewmodel scene & bright 4-point tactical lighting
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(68, w / h, 0.02, 4);
    this.vmScene.add(new THREE.HemisphereLight(0xfff7e6, 0x9b8668, 1.9));
    const vmKey = new THREE.DirectionalLight(0xfff4de, 2.1);
    vmKey.position.set(1.4, 2.6, 2.8);
    const vmFill = new THREE.DirectionalLight(0xd9e8f8, 1.15);
    vmFill.position.set(-2.2, 0.9, 1.8);
    const vmRim = new THREE.DirectionalLight(0xffe7bd, 1.25);
    vmRim.position.set(0.6, 1.8, -2.6);
    this.vmScene.add(vmKey, vmFill, vmRim);

    // Procedural desert/studio reflection environment for PBR metals (prevents black metallic surfaces!)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envSky = new THREE.Mesh(
        new THREE.SphereGeometry(20, 16, 12),
        new THREE.MeshBasicMaterial({ map: this.textures.sky, side: THREE.BackSide })
      );
      const envGround = new THREE.Mesh(
        new THREE.CircleGeometry(19, 16),
        new THREE.MeshBasicMaterial({ color: 0xd9be8f })
      );
      envGround.rotation.x = -Math.PI / 2;
      envGround.position.y = -4;
      envScene.add(envSky, envGround);
      const envRT = pmrem.fromScene(envScene, 0.04);
      this.envRenderTarget = envRT;
      this.scene.environment = envRT.texture;
      this.scene.environmentIntensity = 0.45;
      this.vmScene.environment = envRT.texture;
      this.vmScene.environmentIntensity = 0.95;
      disposeTransientObject(envScene);
      pmrem.dispose();
    } catch {
      // Fallback gracefully in minimal headless GL contexts
    }

    this.viewmodel = new FirstPersonViewmodel(this.textures);
    this.vmScene.add(this.viewmodel.root);
    this.sharedGeos.add(this.shellGeo);
    this.sharedMats.add(this.shellMat);

    // Sky Dome
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(210, 28, 18),
      new THREE.MeshBasicMaterial({ map: this.textures.sky, side: THREE.BackSide, fog: false })
    );
    sky.rotation.y = Math.PI * 0.25;
    this.scene.add(sky);

    // Baked desert lighting feel: sky/sand hemisphere + crisp sun + cool shadow fill
    const hemi = new THREE.HemisphereLight(0xffeec8, 0x8b6e49, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffeed0, 1.65);
    sun.position.set(42, 74, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 12;
    sun.shadow.camera.far = 185;
    sun.shadow.camera.left = -68;
    sun.shadow.camera.right = 68;
    sun.shadow.camera.top = 72;
    sun.shadow.camera.bottom = -72;
    sun.shadow.bias = -0.00045;
    this.scene.add(sun);

    const bounceFill = new THREE.DirectionalLight(0x90b3d4, 0.42);
    bounceFill.position.set(-38, 28, -32);
    this.scene.add(bounceFill);

    // Ground plane with normal-mapped sandstone pavers
    const groundMap = this.textures.sand.map.clone();
    groundMap.needsUpdate = true;
    groundMap.repeat.set(34, 36);
    this.ownedTextures.add(groundMap);
    const groundNorm = this.textures.sand.normalMap.clone();
    groundNorm.needsUpdate = true;
    groundNorm.repeat.set(34, 36);
    this.ownedTextures.add(groundNorm);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(144, 154),
      new THREE.MeshStandardMaterial({
        map: groundMap,
        normalMap: groundNorm,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Map playable geometry + Dust2 fortress decor
    this.buildMapGeometry(map);
    buildDust2Decor(this.scene, this.textures);

    // C4 Bomb on ground
    this.bombGroup = new THREE.Group();
    const bombPack = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.14, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x3b4431, roughness: 0.8 })
    );
    const keypad = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.02, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.6 })
    );
    keypad.position.set(-0.04, 0.075, 0);
    this.bombLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2222 })
    );
    this.bombLed.position.set(0.08, 0.085, -0.04);
    this.bombLight = new THREE.PointLight(0xff2222, 0, 6);
    this.bombLight.position.set(0.08, 0.25, -0.04);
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

      let pair = this.textures.sand_wall;
      let tile = 3.2;
      let roughness = 0.88;
      let metalness = 0.04;
      let tint = 0xffffff;

      if (matKey === 'sand') {
        pair = this.textures.sand;
        tile = 3.5;
        roughness = 0.92;
        this.floorPlatforms.push({
          minX: box.minX,
          maxX: box.maxX,
          minZ: box.minZ,
          maxZ: box.maxZ,
          maxY: box.maxY,
        });
      } else if (matKey === 'crate_wood') {
        pair = this.textures.crate_wood;
        tile = Math.max(1.5, Math.min(w, h, d));
        roughness = 0.82;
      } else if (matKey === 'crate_metal') {
        pair = this.textures.crate_metal;
        tile = Math.max(1.5, Math.min(w, h, d));
        roughness = 0.52;
        metalness = 0.48;
      } else if (matKey === 'door_metal') {
        pair = this.textures.door_metal;
        tile = 3.2;
        roughness = 0.65;
        metalness = 0.25;
      } else if (matKey === 'concrete') {
        pair = this.textures.concrete;
        tile = 3.5;
        roughness = 0.9;
      } else if (matKey === 'brick') {
        pair = this.textures.brick;
        tile = 2.8;
        roughness = 0.88;
        tint = 0xe8dfd5;
      }

      const materials = createTiledPbrBoxMaterials(
        pair,
        w,
        h,
        d,
        tile,
        roughness,
        metalness,
        tint
      );
      for (const m of materials) {
        if (m.map) this.ownedTextures.add(m.map);
        if (m.normalMap) this.ownedTextures.add(m.normalMap);
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materials);
      mesh.position.set(
        (box.minX + box.maxX) / 2,
        (box.minY + box.maxY) / 2,
        (box.minZ + box.maxZ) / 2
      );
      mesh.castShadow = h > 0.35;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // Bomb site A / B ground spray markings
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
      decal.position.set(site.center.x, site.center.y + 0.025, site.center.z);
      this.scene.add(decal);
    }
  }

  private mountOverlays(canvas: HTMLCanvasElement): void {
    const parent = canvas.parentElement ?? document.body;
    const container = document.createElement('div');
    container.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden;';

    const scope = document.createElement('div');
    scope.style.cssText = 'position:absolute;inset:0;display:none;';
    scope.innerHTML = `
      <div style="position:absolute;inset:0;background:radial-gradient(circle at center, transparent 34%, rgba(0,0,0,0.97) 35.2%);"></div>
      <div style="position:absolute;left:0;right:0;top:50%;height:1.5px;background:rgba(10,10,10,0.92);transform:translateY(-50%);"></div>
      <div style="position:absolute;top:0;bottom:0;left:50%;width:1.5px;background:rgba(10,10,10,0.92);transform:translateX(-50%);"></div>
      <div style="position:absolute;left:50%;top:50%;width:5px;height:5px;border-radius:50%;background:#ff2e2e;transform:translate(-50%,-50%);box-shadow:0 0 4px #ff2e2e;"></div>
    `;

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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
  };

  private pushTransientFx(fx: TransientFx): void {
    enforceFxBudget(this.fxList, MAX_TRANSIENT_FX, (evicted) => {
      if (evicted.inVmScene) this.vmScene.remove(evicted.obj);
      else this.scene.remove(evicted.obj);
      disposeTransientObject(evicted.obj, this.sharedGeos, this.sharedMats);
      if (evicted.kind === 'decal') this.decalCount = Math.max(0, this.decalCount - 1);
    });
    this.fxList.push(fx);
  }

  private spawnShellCasing(): void {
    const shell = new THREE.Mesh(this.shellGeo, this.shellMat);
    const port = this.viewmodel.getEjectPortPosition();
    shell.position.copy(port);
    shell.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    this.vmScene.add(shell);
    this.pushTransientFx({
      obj: shell,
      vel: new THREE.Vector3(
        0.55 + Math.random() * 0.35,
        0.75 + Math.random() * 0.45,
        0.15 + Math.random() * 0.2
      ),
      rotVel: new THREE.Vector3(14, 18, 12),
      age: 0,
      maxAge: 0.42,
      kind: 'shell',
      inVmScene: true,
    });
  }

  spawnImpact(fx: ImpactEffect): void {
    const pos = new THREE.Vector3(fx.position.x, fx.position.y, fx.position.z);
    const normal = new THREE.Vector3(fx.normal.x, fx.normal.y, fx.normal.z).normalize();

    if (fx.kind === 'muzzle') {
      const isPlayerMuzzle = fx.actorId
        ? fx.actorId === this.playerId
        : pos.distanceTo(this.playerPos) < 1.8;
      if (isPlayerMuzzle) {
        const res = this.viewmodel.triggerFire();
        if (res.shouldEjectShell && fx.position) {
          this.spawnShellCasing();
        }
      }
      const light = new THREE.PointLight(0xffb84d, 2.5, 7);
      light.position.copy(pos);
      this.scene.add(light);
      this.pushTransientFx({ obj: light, age: 0, maxAge: 0.05, kind: 'light' });
      return;
    }

    if (fx.kind === 'tracer') {
      const start = fx.from
        ? new THREE.Vector3(fx.from.x, fx.from.y, fx.from.z)
        : this.playerPos
            .clone()
            .addScaledVector(this.playerForward, 0.5)
            .add(new THREE.Vector3(0, -0.08, 0));
      const diff = pos.clone().sub(start);
      const len = diff.length();
      if (len > 0.3) {
        const segLen = Math.min(len, 45);
        const geo = new THREE.CylinderGeometry(0.011, 0.011, segLen, 4);
        geo.rotateX(Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          color: 0xffe484,
          transparent: true,
          opacity: 0.85,
        });
        const beam = new THREE.Mesh(geo, mat);
        beam.position.copy(start).addScaledVector(diff.normalize(), segLen * 0.5);
        beam.lookAt(pos);
        this.scene.add(beam);
        this.pushTransientFx({ obj: beam, age: 0, maxAge: 0.075, kind: 'tracer' });
      }
      return;
    }

    if (fx.kind === 'wall') {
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
        this.pushTransientFx({ obj: decal, age: 0, maxAge: 14, kind: 'decal' });
      }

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
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 2.5,
              Math.random() * 1.8,
              (Math.random() - 0.5) * 2.5
            )
          );
        this.scene.add(spark);
        this.pushTransientFx({ obj: spark, vel, age: 0, maxAge: 0.28, kind: 'spark' });
      }
      return;
    }

    if (fx.kind === 'blood' || fx.kind === 'headshot') {
      const count = fx.kind === 'headshot' ? 14 : 9;
      for (let i = 0; i < count; i++) {
        const isSpark = fx.kind === 'headshot' && i < 4;
        const p = new THREE.Mesh(
          new THREE.BoxGeometry(
            isSpark ? 0.045 : 0.065,
            isSpark ? 0.045 : 0.065,
            isSpark ? 0.045 : 0.065
          ),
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
        this.pushTransientFx({ obj: p, vel, age: 0, maxAge: 0.42, kind: 'blood' });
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
      this.pushTransientFx({
        obj: fireball,
        age: 0,
        maxAge: 0.55,
        kind: 'explosion',
        initialScale: 0.6,
      });

      const light = new THREE.PointLight(0xff8424, 6, 18);
      light.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0));
      this.scene.add(light);
      this.pushTransientFx({ obj: light, age: 0, maxAge: 0.35, kind: 'light' });

      for (let i = 0; i < 16; i++) {
        const debris = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.14, 0.14),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0x3b332b : 0xff9f38,
            transparent: true,
            opacity: 0.9,
          })
        );
        debris.position.copy(pos);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          3 + Math.random() * 7,
          (Math.random() - 0.5) * 10
        );
        this.scene.add(debris);
        this.pushTransientFx({ obj: debris, vel, age: 0, maxAge: 0.75, kind: 'spark' });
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
      this.pushTransientFx({
        obj: flashSphere,
        age: 0,
        maxAge: 0.25,
        kind: 'explosion',
        initialScale: 0.5,
      });
      // Flash blindness is driven authoritatively by MatchEngine (line-of-sight checked via player.flashBlindUntil)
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
      const hudHasScope = Boolean(document.getElementById('cs-scope'));
      this.scopeEl.style.display = scopeLevel > 0 && !hudHasScope ? 'block' : 'none';
    }

    const player = actors.find((a) => a.id === playerId) ?? actors.find((a) => a.isPlayer);
    if (player) {
      this.playerId = player.id;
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
          const res = this.viewmodel.triggerFire();
          if (res.shouldEjectShell) {
            this.spawnShellCasing();
          }
        }
        this.lastTrackedAmmo = activeWeapon.ammoInMag;
      }
      this.lastTrackedShotAt = player.lastShotAt;
      this.lastTrackedNextFire = player.nextFireAt;

      if (!player.alive || player.reloadingUntil === 0) {
        this.reloadTimer = 0;
      } else if (player.reloadingUntil !== this.lastTrackedReloadUntil) {
        this.reloadTimer = computeReloadAnimDuration(activeWeapon?.id);
      }
      this.lastTrackedReloadUntil = player.alive ? player.reloadingUntil : 0;

      if (!player.alive || player.flashBlindUntil === 0) {
        this.flashRemaining = 0;
        this.lastTrackedFlashUntil = 0;
      } else if (player.flashBlindUntil !== this.lastTrackedFlashUntil) {
        const delta =
          this.lastTrackedFlashUntil > 0 && player.flashBlindUntil > this.lastTrackedFlashUntil
            ? player.flashBlindUntil - this.lastTrackedFlashUntil
            : 2.2;
        this.triggerFlashBlind(delta);
        this.lastTrackedFlashUntil = player.flashBlindUntil;
      }

      if (!player.alive) {
        this.viewmodel.setWeapon(undefined);
      }
    }

    const seenIds = new Set<string>();
    const animDt = 1 / 60;
    for (const actor of actors) {
      if (player && actor.id === player.id) continue;
      seenIds.add(actor.id);

      let rig = this.actorRigs.get(actor.id);
      if (!rig) {
        rig = createCharacterRig(actor.team);
        this.scene.add(rig.root);
        this.actorRigs.set(actor.id, rig);
      }

      updateCharacterRig(rig, actor, animDt);
    }

    for (const [id, rig] of this.actorRigs) {
      if (!seenIds.has(id)) {
        this.scene.remove(rig.root);
        disposeTransientObject(rig.root, this.sharedGeos, this.sharedMats);
        this.actorRigs.delete(id);
      }
    }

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
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, metalness: 0.25 })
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
        disposeTransientObject(mesh, this.sharedGeos, this.sharedMats);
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
        disposeTransientObject(group, this.sharedGeos, this.sharedMats);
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

    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      this.viewmodel.setReloading(true);
    } else {
      this.viewmodel.setReloading(false);
    }

    this.viewmodel.update(dt, this.playerSpeed, this.playerGrounded, this.currentScopeLevel > 0);

    if (this.bombGroup.visible) {
      const pulse = Math.sin(now * 0.0085) > 0.15;
      (this.bombLed.material as THREE.MeshBasicMaterial).color.setHex(pulse ? 0xff2626 : 0x3b0808);
      this.bombLight.intensity = pulse ? 2.6 : 0;
    }

    if (this.flashEl) {
      if (this.flashRemaining > 0) {
        this.flashRemaining = Math.max(0, this.flashRemaining - dt);
        const ratio = Math.min(1, (this.flashRemaining / Math.max(0.5, this.flashDuration)) * 1.25);
        this.flashEl.style.opacity = String(Math.min(0.96, ratio));
      } else {
        this.flashEl.style.opacity = '0';
      }
    }

    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      fx.age += dt;
      if (fx.age >= fx.maxAge) {
        if (fx.inVmScene) this.vmScene.remove(fx.obj);
        else this.scene.remove(fx.obj);
        disposeTransientObject(fx.obj, this.sharedGeos, this.sharedMats);
        if (fx.kind === 'decal') this.decalCount = Math.max(0, this.decalCount - 1);
        this.fxList.splice(i, 1);
        continue;
      }
      const t = fx.age / fx.maxAge;
      if (fx.vel) {
        fx.vel.y -= (fx.kind === 'shell' ? 6.2 : 9.8) * dt;
        fx.obj.position.addScaledVector(fx.vel, dt);
      }
      if (fx.rotVel) {
        fx.obj.rotation.x += fx.rotVel.x * dt;
        fx.obj.rotation.y += fx.rotVel.y * dt;
        fx.obj.rotation.z += fx.rotVel.z * dt;
      }
      if (fx.kind === 'explosion') {
        const sc = (fx.initialScale ?? 0.5) + t * 5.2;
        fx.obj.scale.set(sc, sc, sc);
      }
      if (fx.obj instanceof THREE.Mesh && fx.obj.material instanceof THREE.Material) {
        if ('opacity' in fx.obj.material && fx.obj.material.transparent) {
          fx.obj.material.opacity =
            fx.kind === 'decal' ? Math.max(0, (1 - t) * 0.9) : Math.max(0, 1 - t);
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
    for (const [, rig] of this.actorRigs) {
      this.scene.remove(rig.root);
      disposeTransientObject(rig.root, this.sharedGeos, this.sharedMats);
    }
    this.actorRigs.clear();
    for (const [, mesh] of this.grenadeMeshes) {
      this.scene.remove(mesh);
      disposeTransientObject(mesh, this.sharedGeos, this.sharedMats);
    }
    this.grenadeMeshes.clear();
    for (const [, group] of this.smokeGroups) {
      this.scene.remove(group);
      disposeTransientObject(group, this.sharedGeos, this.sharedMats);
    }
    this.smokeGroups.clear();
    for (const fx of this.fxList) {
      if (fx.inVmScene) this.vmScene.remove(fx.obj);
      else this.scene.remove(fx.obj);
      disposeTransientObject(fx.obj, this.sharedGeos, this.sharedMats);
    }
    this.fxList = [];
    this.viewmodel.dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();
    disposeTransientObject(this.scene, this.sharedGeos, this.sharedMats);
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.clear();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    disposeMaterialTextureSet(this.textures);
    if (this.overlayEl && this.overlayEl.parentElement) {
      this.overlayEl.parentElement.removeChild(this.overlayEl);
    }
    this.renderer.dispose();
  }
}
