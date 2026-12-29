import * as THREE from 'three';

function createCanvas(
  w: number,
  h: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

function seededNoise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeTexture(
  canvas: HTMLCanvasElement,
  repeat = true,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tangent-space Normal Map from a grayscale height canvas using Sobel filter.
 */
function createNormalFromHeight(heightCanvas: HTMLCanvasElement, strength = 2.4): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const { canvas: out, ctx: outCtx } = createCanvas(w, h);
  const srcCtx = heightCanvas.getContext('2d');

  if (!srcCtx || !outCtx) {
    return makeTexture(out, true, false);
  }

  const src = srcCtx.getImageData(0, 0, w, h).data;
  const dst = outCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      d[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }

  outCtx.putImageData(dst, 0, 0);
  return makeTexture(out, true, false);
}

export interface PbrTexturePair {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

export interface MaterialTextureSet {
  sand: PbrTexturePair;
  sand_wall: PbrTexturePair;
  crate_wood: PbrTexturePair;
  crate_metal: PbrTexturePair;
  door_metal: PbrTexturePair;
  concrete: PbrTexturePair;
  brick: PbrTexturePair;
  gunmetal: THREE.CanvasTexture;
  wood_stock: THREE.CanvasTexture;
  glove: THREE.CanvasTexture;
  siteA: THREE.CanvasTexture;
  siteB: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
  smoke: THREE.CanvasTexture;
}

export function buildProceduralTextures(): MaterialTextureSet {
  return {
    sand: createSandPbr(),
    sand_wall: createSandWallPbr(),
    crate_wood: createWoodCratePbr(),
    crate_metal: createMetalCratePbr(),
    door_metal: createDoorMetalPbr(),
    concrete: createConcretePbr(),
    brick: createBrickPbr(),
    gunmetal: createGunmetalTexture(),
    wood_stock: createWoodStockTexture(),
    glove: createTacticalGloveTexture(),
    siteA: createBombSiteTexture('A'),
    siteB: createBombSiteTexture('B'),
    sky: createSkyTexture(),
    smoke: createSmokePuffTexture(),
  };
}

export function disposeMaterialTextureSet(set: MaterialTextureSet): void {
  const pairs: PbrTexturePair[] = [
    set.sand,
    set.sand_wall,
    set.crate_wood,
    set.crate_metal,
    set.door_metal,
    set.concrete,
    set.brick,
  ];
  for (const pair of pairs) {
    pair.map.dispose();
    pair.normalMap.dispose();
  }
  set.gunmetal.dispose();
  set.wood_stock.dispose();
  set.glove.dispose();
  set.siteA.dispose();
  set.siteB.dispose();
  set.sky.dispose();
  set.smoke.dispose();
}

function createSandPbr(): PbrTexturePair {
  const { canvas, ctx } = createCanvas(256, 256);
  const { canvas: hCanvas, ctx: hCtx } = createCanvas(256, 256);
  if (ctx && hCtx) {
    const rand = seededNoise(101);
    ctx.fillStyle = '#d3b888';
    ctx.fillRect(0, 0, 256, 256);
    hCtx.fillStyle = '#c8c8c8';
    hCtx.fillRect(0, 0, 256, 256);

    // Dust2 sandstone courtyard tiles with slight variation
    for (let y = 0; y < 256; y += 64) {
      const shift = (y / 64) % 2 === 0 ? 0 : 32;
      for (let x = -32; x < 256; x += 64) {
        const delta = Math.floor((rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${210 + delta}, ${184 + delta}, ${134 + Math.floor(delta * 0.8)})`;
        ctx.fillRect(x + shift + 2, y + 2, 60, 60);

        const hVal = 195 + Math.floor((rand() - 0.5) * 24);
        hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
        hCtx.fillRect(x + shift + 2, y + 2, 60, 60);
      }
      ctx.fillStyle = 'rgba(118, 92, 54, 0.34)';
      ctx.fillRect(0, y, 256, 2);
      hCtx.fillStyle = '#585858';
      hCtx.fillRect(0, y, 256, 2);
    }

    // Drifted desert sand patches & fine grit
    for (let i = 0; i < 4200; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const v = rand();
      ctx.fillStyle = v > 0.55 ? 'rgba(246, 229, 192, 0.25)' : 'rgba(136, 108, 68, 0.22)';
      ctx.fillRect(x, y, 2, 2);
      const hv = v > 0.5 ? 215 : 140;
      hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.25)`;
      hCtx.fillRect(x, y, 2, 2);
    }
  }
  return {
    map: makeTexture(canvas, true, true),
    normalMap: createNormalFromHeight(hCanvas, 1.8),
  };
}

function createSandWallPbr(): PbrTexturePair {
  const { canvas, ctx } = createCanvas(256, 256);
  const { canvas: hCanvas, ctx: hCtx } = createCanvas(256, 256);
  if (ctx && hCtx) {
    const rand = seededNoise(202);
    ctx.fillStyle = '#cbb07f';
    ctx.fillRect(0, 0, 256, 256);
    hCtx.fillStyle = '#707070';
    hCtx.fillRect(0, 0, 256, 256);

    const rows = 4;
    const rowH = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const shift = r % 2 === 0 ? 0 : 64;
      for (let x = -64; x < 256; x += 128) {
        const shade = Math.floor((rand() - 0.5) * 22);
        ctx.fillStyle = `rgb(${205 + shade}, ${177 + shade}, ${126 + Math.floor(shade * 0.85)})`;
        ctx.fillRect(x + shift + 3, y + 3, 122, rowH - 6);

        const hv = 185 + Math.floor((rand() - 0.5) * 20);
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x + shift + 3, y + 3, 122, rowH - 6);
      }
      // Mortar groove
      ctx.fillStyle = 'rgba(98, 78, 48, 0.42)';
      ctx.fillRect(0, y, 256, 3);
    }

    // Subtle vertical weathering grime near bottom/top
    const grime = ctx.createLinearGradient(0, 0, 0, 256);
    grime.addColorStop(0, 'rgba(255, 244, 220, 0.14)');
    grime.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    grime.addColorStop(1, 'rgba(72, 54, 32, 0.26)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 0, 256, 256);

    // Pitting & plaster noise
    for (let i = 0; i < 3200; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const bright = rand() > 0.5;
      ctx.fillStyle = bright ? 'rgba(255,244,218,0.18)' : 'rgba(95,72,44,0.2)';
      ctx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = bright ? 'rgba(235,235,235,0.22)' : 'rgba(90,90,90,0.25)';
      hCtx.fillRect(x, y, 2, 2);
    }
  }
  return {
    map: makeTexture(canvas, true, true),
    normalMap: createNormalFromHeight(hCanvas, 2.5),
  };
}

function createWoodCratePbr(): PbrTexturePair {
  const { canvas, ctx } = createCanvas(256, 256);
  const { canvas: hCanvas, ctx: hCtx } = createCanvas(256, 256);
  if (ctx && hCtx) {
    const rand = seededNoise(303);
    ctx.fillStyle = '#9a6a38';
    ctx.fillRect(0, 0, 256, 256);
    hCtx.fillStyle = '#a0a0a0';
    hCtx.fillRect(0, 0, 256, 256);

    // Planks
    for (let y = 0; y < 256; y += 32) {
      const tone = Math.floor((rand() - 0.5) * 24);
      ctx.fillStyle = `rgb(${156 + tone}, ${106 + tone}, ${56 + Math.floor(tone * 0.7)})`;
      ctx.fillRect(0, y + 1, 256, 30);
      ctx.fillStyle = 'rgba(42, 24, 10, 0.6)';
      ctx.fillRect(0, y, 256, 2);

      const hv = 155 + Math.floor((rand() - 0.5) * 20);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(0, y + 1, 256, 30);
      hCtx.fillStyle = '#404040';
      hCtx.fillRect(0, y, 256, 2);
    }

    // Wood grain streaks
    for (let i = 0; i < 650; i++) {
      const x = rand() * 210;
      const y = rand() * 256;
      const len = 24 + rand() * 48;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(62, 34, 14, 0.18)' : 'rgba(218, 168, 108, 0.16)';
      ctx.fillRect(x, y, len, 1.5);
    }

    // Raised wooden outer frame & diagonal cross-brace
    ctx.strokeStyle = '#6f4721';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, 234, 234);
    ctx.beginPath();
    ctx.moveTo(18, 18);
    ctx.lineTo(238, 238);
    ctx.stroke();

    hCtx.strokeStyle = '#e6e6e6';
    hCtx.lineWidth = 22;
    hCtx.strokeRect(11, 11, 234, 234);
    hCtx.beginPath();
    hCtx.moveTo(18, 18);
    hCtx.lineTo(238, 238);
    hCtx.stroke();

    // Inner bevel shadow
    ctx.strokeStyle = 'rgba(34, 18, 6, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 212, 212);

    // Nail heads
    ctx.fillStyle = '#2d241e';
    for (const [nx, ny] of [
      [12, 12],
      [244, 12],
      [12, 244],
      [244, 244],
      [128, 12],
      [128, 244],
    ]) {
      ctx.beginPath();
      ctx.arc(nx, ny, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stencil mark
    ctx.fillStyle = 'rgba(35, 22, 10, 0.56)';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('73-A', 164, 54);
  }
  return {
    map: makeTexture(canvas, true, true),
    normalMap: createNormalFromHeight(hCanvas, 2.8),
  };
}

function createMetalCratePbr(): PbrTexturePair {
  const { canvas, ctx } = createCanvas(256, 256);
  const { canvas: hCanvas, ctx: hCtx } = createCanvas(256, 256);
  if (ctx && hCtx) {
    const rand = seededNoise(404);
    ctx.fillStyle = '#4f5d63';
    ctx.fillRect(0, 0, 256, 256);
    hCtx.fillStyle = '#909090';
    hCtx.fillRect(0, 0, 256, 256);

    for (let x = 0; x < 256; x += 24) {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(x, 0, 8, 256);
      ctx.fillStyle = 'rgba(15,20,25,0.32)';
      ctx.fillRect(x + 12, 0, 6, 256);

      hCtx.fillStyle = '#dedede';
      hCtx.fillRect(x, 0, 10, 256);
      hCtx.fillStyle = '#555555';
      hCtx.fillRect(x + 12, 0, 8, 256);
    }

    ctx.strokeStyle = '#364147';
    ctx.lineWidth = 20;
    ctx.strokeRect(10, 10, 236, 236);
    hCtx.strokeStyle = '#efefef';
    hCtx.lineWidth = 20;
    hCtx.strokeRect(10, 10, 236, 236);

    ctx.fillStyle = '#8999a1';
    hCtx.fillStyle = '#ffffff';
    for (let i = 24; i <= 232; i += 26) {
      ctx.fillRect(i, 8, 4, 4);
      ctx.fillRect(i, 244, 4, 4);
      ctx.fillRect(8, i, 4, 4);
      ctx.fillRect(244, i, 4, 4);
      hCtx.fillRect(i, 8, 4, 4);
      hCtx.fillRect(i, 244, 4, 4);
    }

    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(20,25,30,0.18)' : 'rgba(210,225,230,0.09)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
  }
  return {
    map: makeTexture(canvas, true, true),
    normalMap: createNormalFromHeight(hCanvas, 2.6),
  };
}

function createDoorMetalPbr(): PbrTexturePair {
  const { canvas, ctx } = createCanvas(256, 256);
  const { canvas: hCanvas, ctx: hCtx } = createCanvas(256, 256);
  if (ctx && hCtx) {
    ctx.fillStyle = '#5b4430';
    ctx.fillRect(0, 0, 256, 256);
    hCtx.fillStyle = '#909090';
    hCtx.fillRect(0, 0, 256, 256);

    // Vertical reinforced wood planks
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = x % 64 === 0 ? '#624933' : '#563f2c';
      ctx.fillRect(x + 1, 0, 30, 256);
      ctx.fillStyle = 'rgba(24, 16, 10, 0.55)';
      ctx.fillRect(x, 0, 2, 256);
      hCtx.fillStyle = '#b4b4b4';
      hCtx.fillRect(x + 2, 0, 28, 256);
      hCtx.fillStyle = '#505050';
      hCtx.fillRect(x, 0, 2, 256);
    }

    // Iron frame & horizontal straps
    ctx.fillStyle = '#363d38';
    ctx.fillRect(0, 0, 256, 18);
    ctx.fillRect(0, 238, 256, 18);
    ctx.fillRect(0, 118, 256, 20);
    ctx.fillRect(0, 0, 16, 256);
    ctx.fillRect(240, 0, 16, 256);

    hCtx.fillStyle = '#efefef';
    hCtx.fillRect(0, 0, 256, 18);
    hCtx.fillRect(0, 238, 256, 18);
    hCtx.fillRect(0, 118, 256, 20);
    hCtx.fillRect(0, 0, 16, 256);
    hCtx.fillRect(240, 0, 16, 256);

    // Rivets along iron straps
    ctx.fillStyle = '#8b948c';
    for (let x = 28; x <= 228; x += 40) {
      for (const y of [9, 128, 247]) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return {
    map: makeTexture(canvas, true, true),
    normalMap: createNormalFromHeight(hCanvas, 2.8),
  };
}

function createConcretePbr(): PbrTexturePair {
  const { canvas, ctx } = createCanvas(256, 256);
  const { canvas: hCanvas, ctx: hCtx } = createCanvas(256, 256);
  if (ctx && hCtx) {
    const rand = seededNoise(606);
    ctx.fillStyle = '#807e78';
    ctx.fillRect(0, 0, 256, 256);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 4200; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const bright = rand() > 0.5;
      ctx.fillStyle = bright ? 'rgba(225,222,212,0.16)' : 'rgba(38,38,36,0.2)';
      ctx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = bright ? 'rgba(180,180,180,0.25)' : 'rgba(70,70,70,0.25)';
      hCtx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(42,42,40,0.38)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 253, 253);
  }
  return {
    map: makeTexture(canvas, true, true),
    normalMap: createNormalFromHeight(hCanvas, 1.8),
  };
}

function createBrickPbr(): PbrTexturePair {
  const { canvas, ctx } = createCanvas(256, 256);
  const { canvas: hCanvas, ctx: hCtx } = createCanvas(256, 256);
  if (ctx && hCtx) {
    const rand = seededNoise(707);
    ctx.fillStyle = '#6c5648';
    ctx.fillRect(0, 0, 256, 256);
    hCtx.fillStyle = '#555555';
    hCtx.fillRect(0, 0, 256, 256);

    const rowH = 32;
    const brickW = 64;
    for (let r = 0; r < 8; r++) {
      const y = r * rowH;
      const offset = r % 2 === 0 ? 0 : 32;
      for (let x = -32; x < 256; x += brickW) {
        const d = Math.floor((rand() - 0.5) * 26);
        ctx.fillStyle = `rgb(${134 + d}, ${104 + d}, ${84 + d})`;
        ctx.fillRect(x + offset + 2, y + 2, brickW - 4, rowH - 4);
        const hv = 180 + Math.floor((rand() - 0.5) * 24);
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x + offset + 2, y + 2, brickW - 4, rowH - 4);
      }
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = 'rgba(28, 20, 16, 0.18)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
  }
  return {
    map: makeTexture(canvas, true, true),
    normalMap: createNormalFromHeight(hCanvas, 2.7),
  };
}

function createGunmetalTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(128, 128);
  if (ctx) {
    const rand = seededNoise(808);
    ctx.fillStyle = '#7c8692';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y++) {
      const v = Math.floor((rand() - 0.5) * 18);
      ctx.fillStyle = `rgb(${124 + v}, ${134 + v}, ${146 + v})`;
      ctx.fillRect(0, y, 128, 1);
    }
    for (let i = 0; i < 450; i++) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(240,248,255,0.12)' : 'rgba(40,46,54,0.1)';
      ctx.fillRect(rand() * 128, rand() * 128, 8, 1);
    }
  }
  return makeTexture(canvas, true, true);
}

function createWoodStockTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(128, 128);
  if (ctx) {
    const rand = seededNoise(909);
    ctx.fillStyle = '#b96932';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2) {
      const wave = Math.sin(y * 0.25) * 14 + (rand() - 0.5) * 14;
      ctx.fillStyle = `rgb(${Math.round(184 + wave)}, ${Math.round(104 + wave * 0.6)}, ${Math.round(48 + wave * 0.35)})`;
      ctx.fillRect(0, y, 128, 2);
    }
  }
  return makeTexture(canvas, true, true);
}

function createTacticalGloveTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(128, 128);
  if (ctx) {
    const rand = seededNoise(1010);
    // Classic CS 1.6 olive-khaki camo sleeve fabric
    ctx.fillStyle = '#627052';
    ctx.fillRect(0, 0, 128, 128);
    const blobs = [
      '#7f8b67',
      '#4d5840',
      '#8d7d59',
      '#586649',
    ];
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = blobs[i % blobs.length];
      ctx.beginPath();
      ctx.ellipse(
        rand() * 128,
        rand() * 128,
        8 + rand() * 18,
        6 + rand() * 14,
        rand() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(25, 30, 22, 0.16)';
    for (let y = 0; y < 128; y += 4) {
      ctx.fillRect(0, y, 128, 1);
    }
  }
  return makeTexture(canvas, true, true);
}

function createBombSiteTexture(letter: 'A' | 'B'): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(196, 36, 28, 0.85)';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, 224, 224);

    ctx.strokeStyle = 'rgba(220, 48, 36, 0.92)';
    ctx.lineWidth = 5;
    ctx.strokeRect(30, 30, 196, 196);

    ctx.fillStyle = 'rgba(206, 34, 26, 0.9)';
    ctx.font = 'bold 148px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 128, 134);

    ctx.font = 'bold 20px monospace';
    ctx.fillText('BOMB TARGET', 128, 212);
  }
  return makeTexture(canvas, false, true);
}

function createSkyTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(512, 256);
  if (ctx) {
    const rand = seededNoise(1111);
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#3a6ba4');
    grad.addColorStop(0.32, '#699ac8');
    grad.addColorStop(0.58, '#b4cce0');
    grad.addColorStop(0.76, '#e2d2b6');
    grad.addColorStop(1.0, '#cdb68d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Warm desert sun glow
    const sunGrad = ctx.createRadialGradient(340, 118, 4, 340, 118, 72);
    sunGrad.addColorStop(0, 'rgba(255, 252, 232, 0.95)');
    sunGrad.addColorStop(0.25, 'rgba(255, 235, 185, 0.55)');
    sunGrad.addColorStop(1, 'rgba(255, 220, 160, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(260, 40, 160, 160);

    // Soft wispy desert clouds
    for (let i = 0; i < 48; i++) {
      const cx = rand() * 512;
      const cy = 48 + rand() * 88;
      const rx = 24 + rand() * 56;
      const ry = 5 + rand() * 11;
      const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      cg.addColorStop(0, 'rgba(255, 249, 238, 0.28)');
      cg.addColorStop(1, 'rgba(255, 249, 238, 0)');
      ctx.fillStyle = cg;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  return makeTexture(canvas, false, true);
}

function createSmokePuffTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(128, 128);
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(235, 238, 240, 0.92)');
    grad.addColorStop(0.55, 'rgba(205, 210, 214, 0.65)');
    grad.addColorStop(1, 'rgba(180, 185, 190, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return makeTexture(canvas, false, true);
}
