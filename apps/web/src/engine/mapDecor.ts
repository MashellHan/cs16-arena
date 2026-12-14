import * as THREE from 'three';
import { MaterialTextureSet } from './proceduralTextures';

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addArchway(
  parent: THREE.Group,
  cx: number,
  baseY: number,
  cz: number,
  spanWidth: number,
  archHeight: number,
  depth: number,
  rotateY: number,
  mat: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(cx, baseY, cz);
  g.rotation.y = rotateY;

  const halfW = spanWidth * 0.5;
  const segments = 7;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI;
    const a1 = ((i + 1) / segments) * Math.PI;
    const midA = (a0 + a1) * 0.5;
    const segLen = (Math.PI * halfW) / segments + 0.14;
    const px = -Math.cos(midA) * (halfW - 0.15);
    const py = Math.sin(midA) * archHeight;

    const block = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.55, depth), mat);
    block.position.set(px, py, 0);
    block.rotation.z = midA - Math.PI * 0.5;
    block.castShadow = true;
    block.receiveShadow = true;
    g.add(block);
  }

  parent.add(g);
}

function addTimberBeams(
  parent: THREE.Group,
  startX: number,
  endX: number,
  y: number,
  z: number,
  lengthZ: number,
  step: number,
  mat: THREE.Material
): void {
  for (let x = startX; x <= endX; x += step) {
    addBox(parent, 0.22, 0.24, lengthZ, x, y, z, mat, true);
  }
}

function addShutteredWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotateY: number,
  woodMat: THREE.Material,
  darkMat: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotateY;

  const recess = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 0.16), darkMat);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.2, 0.24), woodMat);
  frameTop.position.y = 0.95;
  const frameBot = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 0.28), woodMat);
  frameBot.position.y = -0.95;
  const shutterL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.7, 0.12), woodMat);
  shutterL.position.set(-0.92, 0, 0.08);
  shutterL.rotation.y = 0.28;
  const shutterR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.7, 0.12), woodMat);
  shutterR.position.set(0.92, 0, 0.08);
  shutterR.rotation.y = -0.28;

  g.add(recess, frameTop, frameBot, shutterL, shutterR);
  parent.add(g);
}

function addPalmTree(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  height: number,
  barkMat: THREE.Material,
  leafMat: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const segs = 5;
  const segH = height / segs;
  let curX = 0;
  for (let i = 0; i < segs; i++) {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 - i * 0.025, 0.28 - i * 0.025, segH + 0.1, 7),
      barkMat
    );
    curX += Math.sin(i * 0.4) * 0.18;
    trunk.position.set(curX, segH * (i + 0.5), 0);
    trunk.rotation.z = -0.04 * i;
    trunk.castShadow = true;
    g.add(trunk);
  }

  const topY = height;
  for (let f = 0; f < 8; f++) {
    const angle = (f / 8) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(curX, topY, 0);
    frondPivot.rotation.y = angle;

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 2.8), leafMat);
    leaf.position.set(0, -0.15, 1.35);
    leaf.rotation.x = 0.34;
    leaf.castShadow = true;
    frondPivot.add(leaf);
    g.add(frondPivot);
  }

  parent.add(g);
}

function addDrum(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  color: number
): void {
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.45 })
  );
  drum.position.set(x, y + 0.575, z);
  drum.castShadow = true;
  drum.receiveShadow = true;
  parent.add(drum);
}

export function buildDust2Decor(scene: THREE.Scene, textures: MaterialTextureSet): void {
  const decor = new THREE.Group();

  const sandstoneMat = new THREE.MeshStandardMaterial({
    map: textures.sand_wall.map,
    normalMap: textures.sand_wall.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.88,
    metalness: 0.02,
  });

  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: 0xb6996a,
    normalMap: textures.sand_wall.normalMap,
    roughness: 0.9,
    metalness: 0.02,
  });

  const woodBeamMat = new THREE.MeshStandardMaterial({
    map: textures.wood_stock,
    color: 0x6b4528,
    roughness: 0.85,
    metalness: 0.05,
  });

  const shutterWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e26,
    roughness: 0.82,
    metalness: 0.05,
  });

  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x1c1713,
    roughness: 0.95,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2f3438,
    roughness: 0.5,
    metalness: 0.65,
  });

  const awningRedMat = new THREE.MeshStandardMaterial({
    color: 0x8f3c2a,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });

  const awningOchreMat = new THREE.MeshStandardMaterial({
    color: 0xb8893c,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });

  const palmBarkMat = new THREE.MeshStandardMaterial({ color: 0x6b4e34, roughness: 0.92 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x4b6e35, roughness: 0.78 });

  // 1. MID DOORS ARCHWAY, SECOND STORY FACADE & IRON HINGES
  addArchway(decor, 0, 3.1, -1.0, 4.4, 1.35, 2.25, 0, trimStoneMat);
  addBox(decor, 20.5, 2.8, 2.2, 0, 8.2, -1.0, sandstoneMat); // Upper tower over Mid Doors
  addBox(decor, 21.2, 0.35, 2.5, 0, 7.0, -1.0, trimStoneMat); // Cornice ledge
  addTimberBeams(decor, -9, 9, 4.15, -1.0, 2.7, 2.2, woodBeamMat);
  addShutteredWindow(decor, -4.5, 8.2, -2.1, Math.PI, shutterWoodMat, darkRecessMat);
  addShutteredWindow(decor, 4.5, 8.2, -2.1, Math.PI, shutterWoodMat, darkRecessMat);
  addShutteredWindow(decor, -4.5, 8.2, 0.1, 0, shutterWoodMat, darkRecessMat);
  addShutteredWindow(decor, 4.5, 8.2, 0.1, 0, shutterWoodMat, darkRecessMat);

  // Mid Doors iron hinge bands & cross bars
  for (const xPos of [-3.5, 3.5]) {
    addBox(decor, 4.8, 0.16, 1.28, xPos, 1.2, -1.0, ironMat);
    addBox(decor, 4.8, 0.16, 1.28, xPos, 3.1, -1.0, ironMat);
  }

  // 2. B DOORS & B WINDOW ARCHES + ROOF PARAPETS
  addArchway(decor, -23.5, 2.6, -39.0, 4.8, 1.2, 3.15, Math.PI / 2, trimStoneMat);
  addBox(decor, 3.3, 0.3, 38.5, -23.5, 5.6, -37.0, trimStoneMat); // B wall parapet cap
  addShutteredWindow(decor, -21.9, 4.2, -46.0, Math.PI / 2, shutterWoodMat, darkRecessMat);
  addShutteredWindow(decor, -21.9, 4.2, -22.5, Math.PI / 2, shutterWoodMat, darkRecessMat);
  // B Window wooden frame trim
  addBox(decor, 3.25, 0.14, 5.2, -23.5, 1.05, -28.5, woodBeamMat);
  addBox(decor, 3.25, 0.14, 5.2, -23.5, 3.15, -28.5, woodBeamMat);

  // 3. LONG HOUSE ARCHWAYS, SECOND FLOOR & ROOF BEAMS
  addArchway(decor, 28, 2.7, 35, 5.8, 1.15, 2.2, 0, trimStoneMat);
  addArchway(decor, 34.5, 2.7, 23, 6.8, 1.2, 2.2, 0, trimStoneMat);
  addBox(decor, 22.4, 0.35, 14.4, 31, 5.65, 29, trimStoneMat);
  addBox(decor, 16, 2.6, 11, 29, 6.9, 29, sandstoneMat); // 2nd floor massing over Long House
  addShutteredWindow(decor, 29, 6.8, 23.4, Math.PI, shutterWoodMat, darkRecessMat);
  addShutteredWindow(decor, 21.0, 6.8, 29, -Math.PI / 2, shutterWoodMat, darkRecessMat);
  addTimberBeams(decor, 22, 40, 5.3, 21.6, 1.4, 2.6, woodBeamMat);

  // Warm lantern inside Long House
  const longLight = new THREE.PointLight(0xffb45c, 1.6, 18);
  longLight.position.set(31, 4.1, 29);
  decor.add(longLight);

  // 4. B TUNNELS VAULT RIBS & ATMOSPHERIC TUNNEL LIGHTS
  for (const tz of [-12, -4, 4, 12, 20, 28]) {
    addBox(decor, 26.2, 0.45, 0.7, -38, 4.35, tz, trimStoneMat);
  }
  addArchway(decor, -36.5, 2.7, -17.0, 8.8, 1.2, 2.2, 0, trimStoneMat);
  addArchway(decor, -35.5, 2.7, 35.0, 8.8, 1.2, 2.2, 0, trimStoneMat);
  addArchway(decor, -23.5, 2.7, 12.5, 6.8, 1.15, 3.2, Math.PI / 2, trimStoneMat);

  for (const lz of [-8, 8, 24]) {
    const tunLight = new THREE.PointLight(0xffaa52, 1.7, 19);
    tunLight.position.set(-38, 3.8, lz);
    decor.add(tunLight);
  }

  // 5. CT SPAWN & A-SITE ARCHITECTURAL TRIM, CANOPIES & CRATE ACCENTS
  // CT Spawn north wall recessed arches & awning
  for (const cx of [-12, 0, 12]) {
    addBox(decor, 1.4, 6.5, 1.2, cx, 3.25, -61.5, trimStoneMat);
  }
  const ctAwning = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.2), awningOchreMat);
  ctAwning.position.set(-12, 3.5, -59.5);
  ctAwning.rotation.x = Math.PI * 0.36;
  decor.add(ctAwning);
  addTimberBeams(decor, -16, -8, 3.8, -60.5, 3.8, 2.5, woodBeamMat);

  // T Spawn market canopy & corner pillars
  const tAwning = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.5), awningRedMat);
  tAwning.position.set(0, 4.2, 59.5);
  tAwning.rotation.x = -Math.PI * 0.35;
  decor.add(tAwning);
  addTimberBeams(decor, -6, 6, 4.5, 60.2, 4.2, 3.0, woodBeamMat);

  // A Site upper tower & goose parapet
  addBox(decor, 14, 3.0, 2.4, 40.5, 6.7, -49.0, sandstoneMat);
  addBox(decor, 14.5, 0.35, 2.8, 40.5, 5.3, -49.0, trimStoneMat);
  addShutteredWindow(decor, 39, 6.8, -47.7, 0, shutterWoodMat, darkRecessMat);
  addShutteredWindow(decor, 43.5, 6.8, -47.7, 0, shutterWoodMat, darkRecessMat);

  // Industrial barrels / drums (tucked neatly against walls/corners, never blocking paths)
  addDrum(decor, 49.0, 0, 18.2, 0x3b5978);
  addDrum(decor, 49.9, 0, 17.5, 0x7c3926);
  addDrum(decor, 18.2, 0, -45.0, 0x4b5c42);
  addDrum(decor, -48.5, 0.8, -51.5, 0x3b5978);
  addDrum(decor, 17.8, 0, 23.0, 0x7c3926);

  // 6. ICONIC DUST2 PALM TREES
  addPalmTree(decor, -8.5, 0, 28, 8.2, palmBarkMat, palmLeafMat);
  addPalmTree(decor, 15.0, 0, -56, 8.8, palmBarkMat, palmLeafMat);
  addPalmTree(decor, 48.0, 0, 28, 9.5, palmBarkMat, palmLeafMat);
  addPalmTree(decor, -48.0, 0, 48, 8.6, palmBarkMat, palmLeafMat);

  // 7. GROUND ROAD CURBS & BASE MOLDING STRIPS (no collision interference, subtle 0.025m height)
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xb09364,
    normalMap: textures.sand.normalMap,
    roughness: 0.92,
  });
  // Mid road lane strips
  addBox(decor, 0.45, 0.03, 38, -9.7, 0.015, 20, curbMat, false);
  addBox(decor, 0.45, 0.03, 38, 9.7, 0.015, 20, curbMat, false);
  // CT Mid curbing
  addBox(decor, 0.45, 0.03, 44, -12.0, 0.015, -26, curbMat, false);
  addBox(decor, 0.45, 0.03, 44, 15.5, 0.015, -26, curbMat, false);

  // 8. OUTER DESERT CITY SKYLINE & TOWERS (Surrounds perimeter walls so horizon looks vast & grounded)
  const skylineBuildings: Array<[number, number, number, number, number, number]> = [
    // [x, z, w, h, d, roofTrim]
    [-46, -78, 22, 18, 16, 1],
    [-16, -82, 26, 15, 18, 1],
    [18, -79, 24, 21, 16, 1],
    [48, -76, 20, 16, 18, 1],
    [69, -46, 18, 17, 26, 1],
    [72, -10, 20, 14, 30, 1],
    [70, 28, 18, 19, 26, 1],
    [42, 78, 26, 16, 18, 1],
    [0, 82, 32, 18, 18, 1],
    [-44, 78, 24, 15, 18, 1],
    [-70, 32, 18, 17, 28, 1],
    [-72, -10, 20, 15, 32, 1],
    [-69, -46, 18, 20, 24, 1],
  ];

  for (const [bx, bz, bw, bh, bd] of skylineBuildings) {
    addBox(decor, bw, bh, bd, bx, bh * 0.5, bz, sandstoneMat, false);
    addBox(decor, bw + 0.6, 0.5, bd + 0.6, bx, bh + 0.25, bz, trimStoneMat, false);
  }

  // Minaret / Mosque-style sandstone tower silhouettes beyond A Site & T Spawn
  addBox(decor, 6.5, 29, 6.5, 28, 14.5, -86, sandstoneMat, false);
  const domeA = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    trimStoneMat
  );
  domeA.position.set(28, 29, -86);
  decor.add(domeA);

  addBox(decor, 7.5, 26, 7.5, -28, 13, 84, sandstoneMat, false);
  const domeT = new THREE.Mesh(
    new THREE.SphereGeometry(4.0, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    trimStoneMat
  );
  domeT.position.set(-28, 26, 84);
  decor.add(domeT);

  // Outer desert sand apron beyond perimeter walls
  const desertApron = new THREE.Mesh(
    new THREE.RingGeometry(72, 190, 32),
    new THREE.MeshStandardMaterial({ color: 0xcab082, roughness: 0.96 })
  );
  desertApron.rotation.x = -Math.PI / 2;
  desertApron.position.y = -0.05;
  decor.add(desertApron);

  scene.add(decor);
}
