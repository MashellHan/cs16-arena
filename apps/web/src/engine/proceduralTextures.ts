import * as THREE from 'three';

function createCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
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

function makeTexture(canvas: HTMLCanvasElement, repeat = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export interface MaterialTextureSet {
  sand: THREE.CanvasTexture;
  sand_wall: THREE.CanvasTexture;
  crate_wood: THREE.CanvasTexture;
  crate_metal: THREE.CanvasTexture;
  door_metal: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  siteA: THREE.CanvasTexture;
  siteB: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
  smoke: THREE.CanvasTexture;
}

export function buildProceduralTextures(): MaterialTextureSet {
  return {
    sand: createSandTexture(),
    sand_wall: createSandWallTexture(),
    crate_wood: createWoodCrateTexture(),
    crate_metal: createMetalCrateTexture(),
    door_metal: createDoorMetalTexture(),
    concrete: createConcreteTexture(),
    brick: createBrickTexture(),
    siteA: createBombSiteTexture('A'),
    siteB: createBombSiteTexture('B'),
    sky: createSkyTexture(),
    smoke: createSmokePuffTexture(),
  };
}

function createSandTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    const rand = seededNoise(101);
    ctx.fillStyle = '#d3b98a';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle stone pavers
    ctx.strokeStyle = 'rgba(130, 102, 62, 0.22)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 64) {
      const offset = (y / 64) % 2 === 0 ? 0 : 32;
      for (let x = -32; x < 256; x += 64) {
        ctx.strokeRect(x + offset, y, 64, 64);
      }
    }

    // Grit speckles
    for (let i = 0; i < 3200; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const v = rand();
      ctx.fillStyle = v > 0.5 ? 'rgba(245, 228, 190, 0.28)' : 'rgba(148, 118, 76, 0.24)';
      ctx.fillRect(x, y, 2, 2);
    }
  }
  return makeTexture(canvas, true);
}

function createSandWallTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    const rand = seededNoise(202);
    ctx.fillStyle = '#cbb07f';
    ctx.fillRect(0, 0, 256, 256);

    // Masonry courses
    const rows = 4;
    const rowH = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const shift = r % 2 === 0 ? 0 : 64;
      for (let x = -64; x < 256; x += 128) {
        const shade = Math.floor((rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${203 + shade}, ${176 + shade}, ${127 + shade})`;
        ctx.fillRect(x + shift + 2, y + 2, 124, rowH - 4);
      }
      ctx.fillStyle = 'rgba(110, 88, 56, 0.35)';
      ctx.fillRect(0, y, 256, 2);
    }

    // Weathering speckles
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,244,218,0.18)' : 'rgba(110,85,52,0.18)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
  }
  return makeTexture(canvas, true);
}

function createWoodCrateTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    const rand = seededNoise(303);
    ctx.fillStyle = '#9b6b3a';
    ctx.fillRect(0, 0, 256, 256);

    // Horizontal planks
    for (let y = 0; y < 256; y += 32) {
      const tone = Math.floor((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${155 + tone}, ${107 + tone}, ${58 + tone})`;
      ctx.fillRect(0, y + 1, 256, 30);
      ctx.fillStyle = 'rgba(48, 28, 12, 0.55)';
      ctx.fillRect(0, y, 256, 2);
    }

    // Wood grain streaks
    for (let i = 0; i < 450; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(65, 38, 16, 0.16)' : 'rgba(210, 162, 102, 0.14)';
      ctx.fillRect(rand() * 220, rand() * 256, 24 + rand() * 40, 1.5);
    }

    // Diagonal brace + outer frame
    ctx.strokeStyle = '#6f4822';
    ctx.lineWidth = 20;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(240, 240);
    ctx.stroke();

    // Inner frame bevel
    ctx.strokeStyle = 'rgba(42, 24, 10, 0.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, 216, 216);

    // Subtle cargo stencil
    ctx.fillStyle = 'rgba(35, 22, 10, 0.52)';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('73-A', 166, 52);
  }
  return makeTexture(canvas, true);
}

function createMetalCrateTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    const rand = seededNoise(404);
    ctx.fillStyle = '#4e5b61';
    ctx.fillRect(0, 0, 256, 256);

    // Corrugated vertical ribs
    for (let x = 0; x < 256; x += 24) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, 0, 8, 256);
      ctx.fillStyle = 'rgba(15,20,25,0.28)';
      ctx.fillRect(x + 12, 0, 6, 256);
    }

    // Heavy border frame
    ctx.strokeStyle = '#364045';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 238, 238);

    // Rivets
    ctx.fillStyle = '#7c8b92';
    for (let i = 24; i <= 232; i += 26) {
      ctx.fillRect(i, 8, 4, 4);
      ctx.fillRect(i, 244, 4, 4);
      ctx.fillRect(8, i, 4, 4);
      ctx.fillRect(244, i, 4, 4);
    }

    // Grime
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(20,25,30,0.16)' : 'rgba(200,215,220,0.08)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
  }
  return makeTexture(canvas, true);
}

function createDoorMetalTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    ctx.fillStyle = '#4a5547';
    ctx.fillRect(0, 0, 256, 256);

    // Vertical armor plates
    ctx.strokeStyle = '#2d352b';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 244);
    ctx.strokeRect(22, 22, 212, 212);

    ctx.fillStyle = 'rgba(25, 32, 24, 0.35)';
    ctx.fillRect(126, 0, 4, 256);

    // Bolts
    ctx.fillStyle = '#8b9987';
    for (let y = 30; y <= 226; y += 48) {
      ctx.beginPath();
      ctx.arc(32, y, 4, 0, Math.PI * 2);
      ctx.arc(224, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle warning stripe bottom
    ctx.fillStyle = 'rgba(204, 152, 42, 0.4)';
    for (let x = 0; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 256);
      ctx.lineTo(x + 16, 256);
      ctx.lineTo(x + 28, 236);
      ctx.lineTo(x + 12, 236);
      ctx.closePath();
      ctx.fill();
    }
  }
  return makeTexture(canvas, true);
}

function createConcreteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    const rand = seededNoise(606);
    ctx.fillStyle = '#7e7d78';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(220,220,210,0.14)' : 'rgba(40,40,38,0.18)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    ctx.strokeStyle = 'rgba(45,45,42,0.3)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
  }
  return makeTexture(canvas, true);
}

function createBrickTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    const rand = seededNoise(707);
    ctx.fillStyle = '#735b4c';
    ctx.fillRect(0, 0, 256, 256);

    const rowH = 32;
    const brickW = 64;
    for (let r = 0; r < 8; r++) {
      const y = r * rowH;
      const offset = r % 2 === 0 ? 0 : 32;
      for (let x = -32; x < 256; x += brickW) {
        const d = Math.floor((rand() - 0.5) * 24);
        ctx.fillStyle = `rgb(${132 + d}, ${102 + d}, ${84 + d})`;
        ctx.fillRect(x + offset + 2, y + 2, brickW - 4, rowH - 4);
      }
    }
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = 'rgba(30, 22, 18, 0.16)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
  }
  return makeTexture(canvas, true);
}

function createBombSiteTexture(letter: 'A' | 'B'): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);

    // Outer spray paint red rectangle with corner brackets
    ctx.strokeStyle = 'rgba(196, 36, 28, 0.85)';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, 224, 224);

    ctx.strokeStyle = 'rgba(220, 48, 36, 0.92)';
    ctx.lineWidth = 5;
    ctx.strokeRect(30, 30, 196, 196);

    // Big bold stencil letter
    ctx.fillStyle = 'rgba(206, 34, 26, 0.9)';
    ctx.font = 'bold 148px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 128, 134);

    // Stencil spray label
    ctx.font = 'bold 20px monospace';
    ctx.fillText('BOMB TARGET', 128, 212);
  }
  return makeTexture(canvas, false);
}

function createSkyTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(32, 256);
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#4f82b8');
    grad.addColorStop(0.45, '#8bb3d1');
    grad.addColorStop(0.74, '#d9c8a9');
    grad.addColorStop(1.0, '#c8b087');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 256);
  }
  return makeTexture(canvas, false);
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
  return makeTexture(canvas, false);
}
