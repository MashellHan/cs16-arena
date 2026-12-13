import * as THREE from 'three';
import {
  ActorState,
  GrenadeProjectile,
  ImpactEffect,
  MapDefinition,
  SmokeCloud,
  WeaponId,
} from '@cs16/shared';

export class ArenaRenderer {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private actorMeshes = new Map<string, THREE.Group>();
  private grenadeMeshes = new Map<string, THREE.Mesh>();
  private smokeMeshes = new Map<string, THREE.Mesh>();
  private bombMesh: THREE.Mesh;

  constructor(canvas: HTMLCanvasElement, map: MapDefinition) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc9b58b);
    this.scene.fog = new THREE.Fog(0xc9b58b, 45, 130);

    this.camera = new THREE.PerspectiveCamera(
      75,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.1,
      260
    );

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    const hemi = new THREE.HemisphereLight(0xfff4dc, 0x7b6647, 1.0);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d6, 1.2);
    sun.position.set(30, 60, 20);
    this.scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshLambertMaterial({ color: 0xd1b88a })
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    for (const box of map.colliders) {
      const w = box.maxX - box.minX;
      const h = box.maxY - box.minY;
      const d = box.maxZ - box.minZ;
      const color =
        box.material === 'door_metal'
          ? 0x4b5c49
          : box.material === 'crate_wood'
            ? 0x9b6f3d
            : box.material === 'crate_metal'
              ? 0x5c646c
              : 0xc2a878;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshLambertMaterial({ color })
      );
      mesh.position.set((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2);
      this.scene.add(mesh);
    }

    this.bombMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.16, 0.25),
      new THREE.MeshLambertMaterial({ color: 0x38412f })
    );
    this.bombMesh.visible = false;
    this.scene.add(this.bombMesh);

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.camera.aspect = Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  spawnImpact(_fx: ImpactEffect): void {
    // cs-engine replaces with full tracers, decals, muzzle flash, and blood particles
  }

  syncActors(
    actors: ActorState[],
    playerId: string,
    scopeLevel: 0 | 1 | 2,
    bombPos: { x: number; y: number; z: number } | null
  ): void {
    const targetFov = scopeLevel === 2 ? 20 : scopeLevel === 1 ? 42 : 75;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const player = actors.find((a) => a.id === playerId);
    if (player) {
      const eyeHeight = player.crouching ? 1.15 : 1.65;
      this.camera.position.set(player.position.x, player.position.y + eyeHeight, player.position.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = player.yaw;
      this.camera.rotation.x = player.pitch;
    }

    for (const actor of actors) {
      if (actor.id === playerId) continue;
      let group = this.actorMeshes.get(actor.id);
      if (!group) {
        group = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.6, 1.35, 0.4),
          new THREE.MeshLambertMaterial({ color: actor.team === 'CT' ? 0x2d4b73 : 0x8f6b43 })
        );
        body.position.y = 0.72;
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.32, 0.32),
          new THREE.MeshLambertMaterial({ color: actor.team === 'CT' ? 0x1b2d44 : 0xd6b492 })
        );
        head.position.y = 1.62;
        group.add(body, head);
        this.scene.add(group);
        this.actorMeshes.set(actor.id, group);
      }
      group.visible = actor.alive;
      group.position.set(actor.position.x, actor.position.y, actor.position.z);
      group.rotation.y = actor.yaw;
    }

    if (bombPos) {
      this.bombMesh.visible = true;
      this.bombMesh.position.set(bombPos.x, bombPos.y + 0.08, bombPos.z);
    } else {
      this.bombMesh.visible = false;
    }
  }

  syncGrenadesAndSmokes(grenades: GrenadeProjectile[], smokes: SmokeCloud[]): void {
    const activeG = new Set<string>();
    for (const g of grenades) {
      if (g.detonated) continue;
      activeG.add(g.id);
      let mesh = this.grenadeMeshes.get(g.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 8, 8),
          new THREE.MeshLambertMaterial({ color: 0x3b4d32 })
        );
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
      let mesh = this.smokeMeshes.get(s.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(s.radius, 12, 12),
          new THREE.MeshLambertMaterial({ color: 0xd0d4d8, transparent: true, opacity: 0.72 })
        );
        this.scene.add(mesh);
        this.smokeMeshes.set(s.id, mesh);
      }
      mesh.position.set(s.position.x, s.position.y + 1.2, s.position.z);
    }
    for (const [id, mesh] of this.smokeMeshes) {
      if (!activeS.has(id)) {
        this.scene.remove(mesh);
        this.smokeMeshes.delete(id);
      }
    }
  }

  setViewmodelWeapon(_weaponId: WeaponId | undefined, _silenced?: boolean): void {
    // cs-engine adds 3D first-person weapon viewmodel & recoil/reload animation
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
