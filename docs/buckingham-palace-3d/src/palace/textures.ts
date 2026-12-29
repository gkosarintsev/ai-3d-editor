import * as THREE from 'three';

export interface PalaceTextureSet {
  portlandAlbedo: THREE.CanvasTexture;
  portlandBump: THREE.CanvasTexture;
  rusticatedBump: THREE.CanvasTexture;
  slateAlbedo: THREE.CanvasTexture;
  slateBump: THREE.CanvasTexture;
  gravelAlbedo: THREE.CanvasTexture;
  gravelBump: THREE.CanvasTexture;
  mallAsphaltAlbedo: THREE.CanvasTexture;
  roadTarmacAlbedo: THREE.CanvasTexture;
  flowerbedAlbedo: THREE.CanvasTexture;
  lawnAlbedo: THREE.CanvasTexture;
  royalStandardAlbedo: THREE.CanvasTexture;
  contactShadowAlpha: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  return [canvas, ctx];
}

function seededNoise(x: number, y: number, seed = 17): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

function createPortlandStoneTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  rusticatedBump: THREE.CanvasTexture;
} {
  const size = 512;
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [rustCanvas, rCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#c5b79f';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#c0c0c0';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? 0 : colW * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = row * rowH;
      const tone = seededNoise(col + 10, row + 3);
      const r = Math.round(196 + tone * 18);
      const g = Math.round(184 + tone * 17);
      const b = Math.round(162 + tone * 15);

      aCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      aCtx.fillRect(x + 1.5, y + 1.5, colW - 3, rowH - 3);

      const streak = seededNoise(col * 3, row * 7, 91);
      if (streak > 0.48) {
        aCtx.fillStyle = 'rgba(105, 96, 82, 0.08)';
        aCtx.fillRect(x + 2, y + 2, colW - 4, rowH * 0.42);
      }

      aCtx.strokeStyle = 'rgba(118, 108, 92, 0.58)';
      aCtx.lineWidth = 2.5;
      aCtx.strokeRect(x + 0.5, y + 0.5, colW - 1, rowH - 1);

      const bVal = Math.round(180 + tone * 40);
      bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bCtx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      bCtx.strokeStyle = '#4e4e4e';
      bCtx.lineWidth = 2.5;
      bCtx.strokeRect(x, y, colW, rowH);

      rCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      rCtx.fillRect(x + 4, y + 4, colW - 8, rowH - 8);
      rCtx.strokeStyle = '#282828';
      rCtx.lineWidth = 6;
      rCtx.strokeRect(x + 1.5, y + 1.5, colW - 3, rowH - 3);
    }
  }

  for (let i = 0; i < 4000; i++) {
    const px = seededNoise(i, 1, 5) * size;
    const py = seededNoise(i, 2, 11) * size;
    const alpha = 0.04 + seededNoise(i, 3, 19) * 0.05;
    aCtx.fillStyle = i % 2 === 0 ? `rgba(248,242,230,${alpha})` : `rgba(88,82,72,${alpha})`;
    aCtx.fillRect(px, py, 2, 2);
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(6, 3);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(6, 3);
  bump.anisotropy = maxAnisotropy;

  const rusticatedBump = new THREE.CanvasTexture(rustCanvas);
  rusticatedBump.wrapS = rusticatedBump.wrapT = THREE.RepeatWrapping;
  rusticatedBump.repeat.set(8, 2);
  rusticatedBump.anisotropy = maxAnisotropy;

  return { albedo, bump, rusticatedBump };
}

function createSlateRoofTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#313842';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 12;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const n = seededNoise(c + 5, r + 9, 41);
      const base = Math.round(44 + n * 20);
      aCtx.fillStyle = `rgb(${base}, ${base + 6}, ${base + 14})`;
      aCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      aCtx.strokeStyle = 'rgba(18, 22, 28, 0.78)';
      aCtx.lineWidth = 1.5;
      aCtx.strokeRect(x, y, colW, rowH);

      const bv = Math.round(130 + n * 55);
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      bCtx.strokeStyle = '#2d2d2d';
      bCtx.strokeRect(x, y, colW, rowH);
    }
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(6, 3);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(6, 3);
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

function createGravelTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#a89678';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 14000; i++) {
    const x = seededNoise(i, 1, 71) * size;
    const y = seededNoise(i, 2, 83) * size;
    const tone = seededNoise(i, 3, 97);
    const r = Math.round(150 + tone * 42);
    const g = Math.round(136 + tone * 38);
    const b = Math.round(112 + tone * 32);
    const rad = 1 + tone * 1.8;
    aCtx.fillStyle = `rgb(${r},${g},${b})`;
    aCtx.fillRect(x, y, rad, rad);

    const bv = Math.round(80 + tone * 150);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, rad, rad);
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(16, 8);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(16, 8);
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

function createMallAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#7e3f3a';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 9000; i++) {
    const x = seededNoise(i, 4, 21) * size;
    const y = seededNoise(i, 5, 33) * size;
    const t = seededNoise(i, 6, 47);
    ctx.fillStyle =
      t > 0.5
        ? `rgba(148, 78, 70, ${0.18 + t * 0.15})`
        : `rgba(82, 40, 36, ${0.18 + t * 0.15})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 16);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createRoadTarmacTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#626873';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4800; i++) {
    const x = seededNoise(i, 15, 61) * size;
    const y = seededNoise(i, 16, 73) * size;
    const t = seededNoise(i, 17, 89);
    ctx.fillStyle = t > 0.5 ? 'rgba(135, 140, 148, 0.16)' : 'rgba(58, 62, 70, 0.18)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 12);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFlowerbedTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#364d26';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2600; i++) {
    const x = seededNoise(i, 21, 37) * size;
    const y = seededNoise(i, 22, 43) * size;
    const t = seededNoise(i, 23, 59);
    const rad = 1.6 + t * 2.2;
    if (t > 0.25) {
      const r = Math.round(168 + t * 55);
      const g = Math.round(24 + t * 24);
      const b = Math.round(28 + t * 22);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
    } else {
      ctx.fillStyle = 'rgba(42, 68, 28, 0.85)';
    }
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createLawnTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#486839';
  ctx.fillRect(0, 0, size, size);

  // Soft organic grass mottling without hard stripes
  for (let i = 0; i < 650; i++) {
    const x = seededNoise(i, 11, 17) * size;
    const y = seededNoise(i, 12, 23) * size;
    const rad = 12 + seededNoise(i, 13, 31) * 28;
    const t = seededNoise(i, 14, 41);
    ctx.fillStyle = t > 0.5 ? 'rgba(84, 116, 62, 0.09)' : 'rgba(48, 72, 36, 0.09)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 8000; i++) {
    const x = seededNoise(i, 7, 13) * size;
    const y = seededNoise(i, 8, 29) * size;
    const t = seededNoise(i, 9, 53);
    ctx.fillStyle = t > 0.5 ? 'rgba(104, 138, 74, 0.14)' : 'rgba(38, 56, 28, 0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function drawStylizedLion(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, fill: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-24, -6, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-29, -18, 10, 4);
  ctx.fillRect(-20, 4, 6, 14);
  ctx.fillRect(-8, 4, 6, 14);
  ctx.fillRect(10, 4, 6, 14);
  ctx.fillRect(20, 4, 6, 14);
  ctx.lineWidth = 4;
  ctx.strokeStyle = fill;
  ctx.beginPath();
  ctx.moveTo(24, -2);
  ctx.bezierCurveTo(38, -14, 30, -24, 18, -18);
  ctx.stroke();
  ctx.restore();
}

function createRoyalStandardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);
  const hw = w / 2;
  const hh = h / 2;

  ctx.fillStyle = '#b91c22';
  ctx.fillRect(0, 0, hw, hh);
  ctx.fillRect(hw, hh, hw, hh);

  for (const [ox, oy] of [
    [0, 0],
    [hw, hh],
  ]) {
    drawStylizedLion(ctx, ox + hw * 0.5, oy + hh * 0.24, 1.85, '#f2c138');
    drawStylizedLion(ctx, ox + hw * 0.5, oy + hh * 0.51, 1.85, '#f2c138');
    drawStylizedLion(ctx, ox + hw * 0.5, oy + hh * 0.78, 1.85, '#f2c138');
  }

  ctx.fillStyle = '#f2c138';
  ctx.fillRect(hw, 0, hw, hh);
  ctx.strokeStyle = '#b91c22';
  ctx.lineWidth = 8;
  ctx.strokeRect(hw + 22, 22, hw - 44, hh - 44);
  ctx.lineWidth = 4;
  ctx.strokeRect(hw + 36, 36, hw - 72, hh - 72);
  ctx.save();
  ctx.translate(hw + hw * 0.5, hh * 0.5);
  ctx.rotate(-Math.PI * 0.36);
  drawStylizedLion(ctx, 0, 0, 2.5, '#b91c22');
  ctx.restore();

  ctx.fillStyle = '#183f7d';
  ctx.fillRect(0, hh, hw, hh);
  ctx.save();
  ctx.translate(hw * 0.5, hh * 1.52);
  ctx.fillStyle = '#f2c138';
  ctx.beginPath();
  ctx.moveTo(-48, -68);
  ctx.quadraticCurveTo(60, -82, 54, -20);
  ctx.lineTo(14, 72);
  ctx.lineTo(-44, 72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#183f7d';
  ctx.beginPath();
  ctx.moveTo(-26, -42);
  ctx.lineTo(28, -32);
  ctx.lineTo(6, 52);
  ctx.lineTo(-26, 52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f8e08e';
  ctx.lineWidth = 3;
  for (let s = -20; s <= 18; s += 8) {
    ctx.beginPath();
    ctx.moveTo(s, -38);
    ctx.lineTo(s * 0.6, 52);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10, 12, 18, 0.72)');
  grad.addColorStop(0.5, 'rgba(10, 12, 18, 0.30)');
  grad.addColorStop(1, 'rgba(10, 12, 18, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function createPalaceTextures(maxAnisotropy: number): PalaceTextureSet {
  const portland = createPortlandStoneTextures(maxAnisotropy);
  const slate = createSlateRoofTextures(maxAnisotropy);
  const gravel = createGravelTextures(maxAnisotropy);
  const mallAsphaltAlbedo = createMallAsphaltTexture(maxAnisotropy);
  const roadTarmacAlbedo = createRoadTarmacTexture(maxAnisotropy);
  const flowerbedAlbedo = createFlowerbedTexture(maxAnisotropy);
  const lawnAlbedo = createLawnTexture(maxAnisotropy);
  const royalStandardAlbedo = createRoyalStandardTexture(maxAnisotropy);
  const contactShadowAlpha = createContactShadowTexture();

  const all = [
    portland.albedo,
    portland.bump,
    portland.rusticatedBump,
    slate.albedo,
    slate.bump,
    gravel.albedo,
    gravel.bump,
    mallAsphaltAlbedo,
    roadTarmacAlbedo,
    flowerbedAlbedo,
    lawnAlbedo,
    royalStandardAlbedo,
    contactShadowAlpha,
  ];

  return {
    portlandAlbedo: portland.albedo,
    portlandBump: portland.bump,
    rusticatedBump: portland.rusticatedBump,
    slateAlbedo: slate.albedo,
    slateBump: slate.bump,
    gravelAlbedo: gravel.albedo,
    gravelBump: gravel.bump,
    mallAsphaltAlbedo,
    roadTarmacAlbedo,
    flowerbedAlbedo,
    lawnAlbedo,
    royalStandardAlbedo,
    contactShadowAlpha,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
