import * as THREE from 'three';
import { TeamLivery } from './types';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Smooth periodic hash in [0, 1] for seamlessly tileable procedural noise. */
function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

/** Seamless tileable bilinear value noise with Hermite smoothing. */
function tileableNoise2D(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2Periodic(ix, iy, freq, seed);
  const b = hash2Periodic(ix + 1, iy, freq, seed);
  const c = hash2Periodic(ix, iy + 1, freq, seed);
  const d = hash2Periodic(ix + 1, iy + 1, freq, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Multi-octave domain-warped hydraulic/ridge erosion noise in [0, 1] for gullies, soil wear & gravel washouts. */
function tileableErosionNoise(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  const warpX = (tileableNoise2D(u, v, baseFreq, seed + 17) - 0.5) * 0.16;
  const warpY = (tileableNoise2D(u + 0.37, v + 0.61, baseFreq, seed + 43) - 0.5) * 0.16;
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    const n = tileableNoise2D(u + warpX, v + warpY, freq, seed + o * 101);
    // Ridged/gully transform sharpens erosion channels naturally
    const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    sum += ridge * ridge * amp;
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0.5;
}

export function createAsphaltTextures(
  maxAniso: number,
  tintHex: string,
  isWet: boolean
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const rand = seededRand(42);

  // Albedo canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const base = new THREE.Color(tintHex);
  const wetDarken = isWet ? 0.68 : 1.0;
  const r0 = Math.round(base.r * 255 * wetDarken);
  const g0 = Math.round(base.g * 255 * wetDarken);
  const b0 = Math.round(base.b * 255 * wetDarken);

  cCtx.fillStyle = `rgb(${r0},${g0},${b0})`;
  cCtx.fillRect(0, 0, size, size);

  // Twin darker rubbered racing grooves along natural tire tracks + subtle shoulder sheen
  const groove = cCtx.createLinearGradient(0, 0, size, 0);
  groove.addColorStop(0.0, 'rgba(0,0,0,0.14)');
  groove.addColorStop(0.14, 'rgba(255,255,255,0.03)');
  groove.addColorStop(0.28, isWet ? 'rgba(0,0,0,0.38)' : 'rgba(0,0,0,0.28)');
  groove.addColorStop(0.39, 'rgba(0,0,0,0.12)');
  groove.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  groove.addColorStop(0.61, 'rgba(0,0,0,0.12)');
  groove.addColorStop(0.72, isWet ? 'rgba(0,0,0,0.38)' : 'rgba(0,0,0,0.28)');
  groove.addColorStop(0.86, 'rgba(255,255,255,0.03)');
  groove.addColorStop(1.0, 'rgba(0,0,0,0.14)');
  cCtx.fillStyle = groove;
  cCtx.fillRect(0, 0, size, size);

  // Subtle longitudinal brushed tire marks
  for (let i = 0; i < 48; i++) {
    const tx = size * (0.22 + rand() * 0.56);
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.025)';
    cCtx.fillRect(tx, 0, 1 + rand() * 2.5, size);
  }

  // Subtle marbles / dark rubber outside the racing groove
  for (let i = 0; i < 650; i++) {
    const mx = rand() < 0.5 ? rand() * size * 0.17 : size * 0.83 + rand() * size * 0.17;
    const my = rand() * size;
    cCtx.fillStyle = 'rgba(10,12,16,0.20)';
    cCtx.fillRect(mx, my, 2 + rand() * 2, 2 + rand() * 2);
  }

  // Shared organic standing-water puddle pools so darkened wet albedo & mirror roughness match 1:1
  const puddleDefs: Array<{ x: number; y: number; rx: number; ry: number; rot: number }> = [];
  if (isWet) {
    for (let i = 0; i < 16; i++) {
      puddleDefs.push({
        x: 42 + rand() * (size - 84),
        y: rand() * size,
        rx: 28 + rand() * 68,
        ry: 46 + rand() * 98,
        rot: (rand() - 0.5) * 0.5,
      });
    }
    for (const p of puddleDefs) {
      cCtx.save();
      cCtx.translate(p.x, p.y);
      cCtx.rotate(p.rot);
      cCtx.scale(p.rx / 60, p.ry / 60);
      const pg = cCtx.createRadialGradient(0, 0, 4, 0, 0, 60);
      pg.addColorStop(0, 'rgba(6, 12, 20, 0.52)');
      pg.addColorStop(0.65, 'rgba(10, 18, 28, 0.30)');
      pg.addColorStop(1, 'rgba(10, 18, 28, 0)');
      cCtx.fillStyle = pg;
      cCtx.beginPath();
      cCtx.arc(0, 0, 60, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.restore();
    }
  }

  // Asphalt aggregate speckle layered with subtle hydraulic weathering erosion patches
  const img = cCtx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = (rand() - 0.5) * (isWet ? 16 : 26);
      const er = (tileableErosionNoise(x / size, v, 4, 3, 211) - 0.52) * (isWet ? 14 : 18);
      d[idx] = Math.max(0, Math.min(255, d[idx] + n - er));
      d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + n - er));
      d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + n - er));
    }
  }
  cCtx.putImageData(img, 0, 0);

  // Crisp FIA white track edge lines with slight weathering
  cCtx.fillStyle = isWet ? 'rgba(218, 228, 238, 0.90)' : 'rgba(244, 247, 250, 0.94)';
  cCtx.fillRect(10, 0, 12, size);
  cCtx.fillRect(size - 22, 0, 12, size);
  cCtx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  cCtx.fillRect(22, 0, 2, size);
  cCtx.fillRect(size - 24, 0, 2, size);

  // Bump canvas
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);
  const bd = bImg.data;
  for (let i = 0; i < bd.length; i += 4) {
    const v = Math.floor(92 + rand() * 136);
    bd[i] = v;
    bd[i + 1] = v;
    bd[i + 2] = v;
    bd[i + 3] = 255;
  }
  bCtx.putImageData(bImg, 0, 0);
  // Smooth out micro-bump inside standing water puddles so water reads flat & glassy!
  if (isWet) {
    for (const p of puddleDefs) {
      bCtx.save();
      bCtx.translate(p.x, p.y);
      bCtx.rotate(p.rot);
      bCtx.scale(p.rx / 60, p.ry / 60);
      const bg = bCtx.createRadialGradient(0, 0, 4, 0, 0, 60);
      bg.addColorStop(0, 'rgba(140,140,140,0.92)');
      bg.addColorStop(0.7, 'rgba(140,140,140,0.55)');
      bg.addColorStop(1, 'rgba(140,140,140,0)');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.arc(0, 0, 60, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    }
  }

  // Roughness canvas (near-mirror puddles in wet conditions contrasting against damp asphalt)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = isWet ? '#646464' : '#d6d6d6';
  rCtx.fillRect(0, 0, size, size);
  if (isWet) {
    // Slightly slicker wet racing tire tracks
    const rg = rCtx.createLinearGradient(0, 0, size, 0);
    rg.addColorStop(0, 'rgba(52,52,52,0)');
    rg.addColorStop(0.28, 'rgba(32,32,32,0.52)');
    rg.addColorStop(0.5, 'rgba(65,65,65,0.12)');
    rg.addColorStop(0.72, 'rgba(32,32,32,0.52)');
    rg.addColorStop(1, 'rgba(52,52,52,0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(0, 0, size, size);

    for (const p of puddleDefs) {
      rCtx.save();
      rCtx.translate(p.x, p.y);
      rCtx.rotate(p.rot);
      rCtx.scale(p.rx / 60, p.ry / 60);
      const pg = rCtx.createRadialGradient(0, 0, 2, 0, 0, 60);
      pg.addColorStop(0, 'rgba(6,6,6,0.96)');
      pg.addColorStop(0.68, 'rgba(18,18,18,0.88)');
      pg.addColorStop(1, 'rgba(18,18,18,0)');
      rCtx.fillStyle = pg;
      rCtx.beginPath();
      rCtx.arc(0, 0, 60, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.restore();
    }
  } else {
    // Slightly glossier twin tire grooves catch low afternoon sun
    const rg = rCtx.createLinearGradient(0, 0, size, 0);
    rg.addColorStop(0, 'rgba(200,200,200,0)');
    rg.addColorStop(0.32, 'rgba(115,115,115,0.55)');
    rg.addColorStop(0.5, 'rgba(170,170,170,0.2)');
    rg.addColorStop(0.68, 'rgba(115,115,115,0.55)');
    rg.addColorStop(1, 'rgba(200,200,200,0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(0, 0, size, size);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(maxAniso, 8);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(maxAniso, 4);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = Math.min(maxAniso, 4);

  return { map, bumpMap, roughnessMap };
}

export function createCarbonTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#11151c';
  ctx.fillRect(0, 0, size, size);

  // Authentic fine 2x2 diagonal twill carbon-fiber weave with subtle fiber highlight gradients
  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const ix = x / cell;
      const iy = y / cell;
      const diag = (ix + iy) % 4;
      const isWarp = diag < 2;
      const g = isWarp
        ? ctx.createLinearGradient(x, y, x + cell, y)
        : ctx.createLinearGradient(x, y, x, y + cell);
      if (isWarp) {
        g.addColorStop(0.0, '#161b23');
        g.addColorStop(0.3, '#262d38');
        g.addColorStop(0.55, '#313946');
        g.addColorStop(0.82, '#202630');
        g.addColorStop(1.0, '#13171e');
      } else {
        g.addColorStop(0.0, '#10141a');
        g.addColorStop(0.3, '#1a2029');
        g.addColorStop(0.55, '#242a35');
        g.addColorStop(0.82, '#171c24');
        g.addColorStop(1.0, '#0f1318');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);

      // Subtle micro-weave shadow seam between tows
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(x + 0.3, y + 0.3, cell - 0.6, cell - 0.6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = Math.max(4, maxAniso);
  return tex;
}

export function createGroundTexture(maxAniso: number, baseHex: string, accentHex: string): THREE.CanvasTexture {
  const size = 512;
  const rand = seededRand(99);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Organic layered meadow/lawn patches scaled naturally for vast terrain
  const baseCol = new THREE.Color(baseHex);
  const accCol = new THREE.Color(accentHex);
  for (let i = 0; i < 58; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 44 + rand() * 104;
    const mixCol = baseCol.clone().lerp(accCol, 0.25 + rand() * 0.55);
    const stopColor = `rgba(${Math.round(mixCol.r * 255)},${Math.round(mixCol.g * 255)},${Math.round(mixCol.b * 255)},0.22)`;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const cx = px + ox;
        const cy = py + oy;
        if (cx + rad < 0 || cx - rad > size || cy + rad < 0 || cy - rad > size) continue;
        const rg = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
        rg.addColorStop(0, stopColor);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Hydraulic erosion noise carving natural soil drainage hollows, ridges & sediment variation
  const gImg = ctx.getImageData(0, 0, size, size);
  const gd = gImg.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const e = tileableErosionNoise(x / size, v, 4, 4, 919);
      const ridgeLift = (e - 0.48) * 34;
      const soilShift = e < 0.34 ? (0.34 - e) * 42 : 0;
      gd[idx] = Math.max(0, Math.min(255, gd[idx] + ridgeLift + soilShift * 0.55));
      gd[idx + 1] = Math.max(0, Math.min(255, gd[idx + 1] + ridgeLift - soilShift * 0.18));
      gd[idx + 2] = Math.max(0, Math.min(255, gd[idx + 2] + ridgeLift * 0.7 - soilShift * 0.38));
    }
  }
  ctx.putImageData(gImg, 0, 0);

  // Subtle darker loam / turf tufts so grass feels rich rather than flat plastic
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 3.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.065)';
    ctx.fillRect(x, y, w, w);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

export function createKerbTexture(maxAniso: number, colorA: string, colorB: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 64, 128, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCheckeredLineTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = c.width / cols;
  const ch = c.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#f8fafc' : '#111318';
      ctx.fillRect(col * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCrowdTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(777);

  // Architectural shaded concrete grandstand riser backing
  ctx.fillStyle = '#283242';
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical stair aisles dividing seating bays
  for (const ax of [128, 256, 384]) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(ax - 7, 0, 14, h);
    ctx.fillStyle = '#334155';
    ctx.fillRect(ax - 7, 0, 2, h);
    ctx.fillRect(ax + 5, 0, 2, h);
    // Yellow safety nosing along steps
    ctx.fillStyle = 'rgba(250,204,21,0.55)';
    for (let sy = 14; sy < h; sy += 24) {
      ctx.fillRect(ax - 5, sy, 10, 2);
    }
  }

  // Stadium seat rows (molded plastic seats + soft riser AO shadow)
  const seatPalette = ['#1e3a5f', '#254a78', '#1f3654', '#2c3d52'];
  for (let row = 0; row < 10; row++) {
    const ry = row * 24 + 4;
    ctx.fillStyle = 'rgba(2,6,23,0.42)';
    ctx.fillRect(0, ry + 16, w, 6);
    for (let sx = 4; sx < w - 6; sx += 11) {
      if (Math.abs((sx % 128) - 128) < 10 || (sx % 128) < 9) continue;
      ctx.fillStyle = seatPalette[Math.floor(rand() * seatPalette.length)];
      ctx.beginPath();
      ctx.roundRect(sx, ry + 2, 8.5, 13, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(sx + 1, ry + 3, 6.5, 2.5);
    }
  }

  // Occasional subtle fan banners draped along terrace front edge
  const bannerCols = ['#e10600', '#00d2be', '#facc15', '#ff8000', '#0c46c4'];
  for (let bx = 22; bx < w - 60; bx += 118) {
    ctx.fillStyle = bannerCols[Math.floor(rand() * bannerCols.length)];
    ctx.fillRect(bx, h - 22, 46, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(bx + 5, h - 18, 36, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

export function createSponsorBoardTexture(
  label: string,
  bgColor: string,
  textColor: string,
  accentColor: string,
  maxAniso: number,
  subLabel?: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  // Rich base coat
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 96);

  // Subtle vertical depth gradient for realistic vinyl/LED sheen
  const vGrad = ctx.createLinearGradient(0, 0, 0, 96);
  vGrad.addColorStop(0, 'rgba(255,255,255,0.14)');
  vGrad.addColorStop(0.45, 'rgba(255,255,255,0.0)');
  vGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 512, 96);

  // Dynamic diagonal motorsport accent slashes at both edges
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(54, 0);
  ctx.lineTo(28, 96);
  ctx.lineTo(0, 96);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(512, 0);
  ctx.lineTo(484, 0);
  ctx.lineTo(458, 96);
  ctx.lineTo(512, 96);
  ctx.closePath();
  ctx.fill();

  // Secondary thin pinstripe slash
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.moveTo(62, 0);
  ctx.lineTo(70, 0);
  ctx.lineTo(44, 96);
  ctx.lineTo(36, 96);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Crisp top & bottom trim bars
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 88, 512, 8);

  // Subtle inner metallic hairline frame
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(4, 10, 504, 76);

  // Primary bold italic wordmark
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (subLabel) {
    ctx.font = 'italic 800 38px "Chakra Petch", sans-serif';
    ctx.fillText(label, 256, 42);
    ctx.globalAlpha = 0.82;
    ctx.font = '700 13px "Chakra Petch", sans-serif';
    ctx.fillText(subLabel.toUpperCase(), 256, 72);
    ctx.globalAlpha = 1;
  } else {
    ctx.font = 'italic 800 42px "Chakra Petch", sans-serif';
    ctx.fillText(label, 256, 50);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/** Crisp dark-carbon track corner signboard with turn number pill and white uppercase name. */
export function createCornerSignTexture(
  turnLabel: string,
  nameLabel: string,
  accentColor: string,
  maxAniso: number,
  subtitle = 'CIRCUIT DE MONACO'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0b1018';
  ctx.fillRect(0, 0, 512, 128);

  // Accent left block for turn badge
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 800 54px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(turnLabel, 64, 66);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 800 36px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(nameLabel.toUpperCase(), 148, 56);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 16px "Chakra Petch", sans-serif';
  ctx.fillText(subtitle.toUpperCase(), 148, 92);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 122);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
  grad.addColorStop(0.0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.36)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [20, 24, 32];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function contrastInk(hex: string): string {
  const [r, g, b] = parseHexRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0f172a' : '#f8fafc';
}

function drawCarbonBand(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#05070b';
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 8) {
      if (((x >> 3) + (y >> 3)) & 1) {
        ctx.fillRect(x, y, 4, 4);
      } else {
        ctx.fillRect(x + 4, y + 4, 4, 4);
      }
    }
  }
  ctx.restore();
}

function drawSheenAndSeams(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0.0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.24, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(0.55, 'rgba(0,0,0,0.0)');
  sheen.addColorStop(1.0, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Subtle bodywork panel seam lines
  ctx.strokeStyle = 'rgba(0,0,0,0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.28, 0);
  ctx.lineTo(w * 0.26, h);
  ctx.moveTo(w * 0.72, 0);
  ctx.lineTo(w * 0.76, h);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.28 + 2, 0);
  ctx.lineTo(w * 0.26 + 2, h);
  ctx.stroke();
}

export function createNumberPlateTexture(num: number, bg: string, fg: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle top-to-bottom clearcoat sheen
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.14)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Slanted racing header & footer accent rails
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 20);
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.lineTo(256, 22);
  ctx.lineTo(234, 34);
  ctx.lineTo(22, 34);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(15,23,42,0.45)';
  ctx.fillRect(0, 232, 256, 24);
  ctx.fillStyle = accent;
  ctx.fillRect(36, 240, 184, 6);

  // Crisp outlined bold italic racing number with automatic light/dark ink contrast
  const textInk = contrastInk(bg);
  ctx.font = 'italic 800 146px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = textInk === '#0f172a' ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.32)';
  ctx.strokeText(String(num), 128, 140);
  ctx.fillStyle = textInk;
  ctx.fillText(String(num), 128, 140);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createFinNumberTexture(team: TeamLivery): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = team.secondary;
  ctx.fillRect(0, 0, 256, 128);
  drawCarbonBand(ctx, 256, 128);

  // Bold diagonal primary & accent racing slash behind number
  ctx.fillStyle = team.primary;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(148, 0);
  ctx.lineTo(96, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = team.accent;
  ctx.beginPath();
  ctx.moveTo(146, 0);
  ctx.lineTo(164, 0);
  ctx.lineTo(112, 128);
  ctx.lineTo(94, 128);
  ctx.closePath();
  ctx.fill();

  // Sharp driver code badge on upper corner
  const secInk = contrastInk(team.secondary);
  ctx.fillStyle = secInk;
  ctx.globalAlpha = 0.85;
  ctx.font = 'italic 700 26px "Chakra Petch", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(team.driverCode, 240, 14);
  ctx.globalAlpha = 1;

  // Racing number high contrast
  const numInk = contrastInk(team.primary);
  ctx.font = 'italic 800 84px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.strokeText(String(team.number), 18, 72);
  ctx.fillStyle = numInk;
  ctx.fillText(String(team.number), 18, 72);

  // Thin top accent stripe
  ctx.fillStyle = team.accent;
  ctx.fillRect(0, 0, 256, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCoolingLouverTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#12151c';
  ctx.fillRect(0, 0, 256, 96);

  // Perimeter trim bezel
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  // 8 angled shark-gill cooling slats
  for (let i = 0; i < 8; i++) {
    const x = 18 + i * 28;
    ctx.fillStyle = '#030508';
    ctx.beginPath();
    ctx.moveTo(x + 8, 12);
    ctx.lineTo(x + 22, 12);
    ctx.lineTo(x + 12, 84);
    ctx.lineTo(x - 2, 84);
    ctx.closePath();
    ctx.fill();

    // Specular louver leading lip
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 22, 12);
    ctx.lineTo(x + 12, 84);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHpBadgeTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.fillStyle = '#0096d6';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.46, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 800 132px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('hp', size / 2 - 2, size / 2 + 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createLiveryStripeTexture(team: TeamLivery, side: 'right' | 'left' = 'right'): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const primary = team.primary;
  const secondary = team.secondary;
  const accent = team.accent;
  const primaryInk = contrastInk(primary);
  const secondaryInk = contrastInk(secondary);

  // Draw directional livery shapes with front at x=0 and rear at x=w, mirrored on left side
  ctx.save();
  if (side === 'left') {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }

  // Base team primary coat
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, w, h);

  // Subtle dark lower carbon undercut band shared by modern ground-effect cars
  ctx.fillStyle = '#0c0f15';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.84);
  ctx.quadraticCurveTo(w * 0.45, h * 0.88, w, h * 0.66);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  drawCarbonBand(ctx, w, h);

  switch (team.id) {
    case 'rosso': {
      // Ferrari SF-26: Rosso Corsa red + larger bold white HP band + blue HP ring + yellow Modena stripe
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(w * 0.48, 0);
      ctx.lineTo(w * 0.84, 0);
      ctx.quadraticCurveTo(w * 0.72, h * 0.56, w * 0.88, h);
      ctx.lineTo(w * 0.52, h);
      ctx.quadraticCurveTo(w * 0.36, h * 0.56, w * 0.48, 0);
      ctx.closePath();
      ctx.fill();

      // Rear exposed gloss black carbon tail
      ctx.fillStyle = '#111318';
      ctx.beginPath();
      ctx.moveTo(w * 0.84, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.86, h);
      ctx.quadraticCurveTo(w * 0.72, h * 0.55, w * 0.84, 0);
      ctx.closePath();
      ctx.fill();

      // Iconic blue HP partner emblem inside white band
      ctx.fillStyle = '#0096d6';
      ctx.beginPath();
      ctx.arc(w * 0.64, h * 0.46, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 800 54px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('hp', w * 0.64, h * 0.47);

      // Sweeping yellow Modena racing ribbon
      ctx.strokeStyle = accent;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(w * 0.02, h * 0.18);
      ctx.bezierCurveTo(w * 0.34, h * 0.12, w * 0.56, h * 0.32, w * 0.98, h * 0.22);
      ctx.stroke();

      // Italian tricolore micro-badge along sill
      ctx.fillStyle = '#009246';
      ctx.fillRect(w * 0.08, h * 0.76, 34, 20);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.08 + 34, h * 0.76, 34, 20);
      ctx.fillStyle = '#ce2b37';
      ctx.fillRect(w * 0.08 + 68, h * 0.76, 34, 20);
      break;
    }

    case 'papaya': {
      // McLaren MCL40: Papaya orange + aggressive anthracite carbon blades + sky accent
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.62);
      ctx.lineTo(w * 0.28, h * 0.44);
      ctx.lineTo(w * 0.48, h * 0.74);
      ctx.lineTo(w * 0.74, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Twin sharp sky-blue & white speed blades
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.42, h * 0.76);
      ctx.lineTo(w * 0.69, 0);
      ctx.lineTo(w * 0.75, 0);
      ctx.lineTo(w * 0.49, h * 0.78);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(w * 0.06, h * 0.14);
      ctx.lineTo(w * 0.42, h * 0.14);
      ctx.lineTo(w * 0.36, h * 0.22);
      ctx.lineTo(w * 0.02, h * 0.22);
      ctx.closePath();
      ctx.fill();

      // Subtle dark rear mesh accent
      ctx.fillStyle = '#ff7a00';
      ctx.beginPath();
      ctx.moveTo(w * 0.78, h * 0.38);
      ctx.lineTo(w * 0.96, h * 0.22);
      ctx.lineTo(w * 0.92, h * 0.34);
      ctx.lineTo(w * 0.74, h * 0.5);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'bull': {
      // Red Bull RB22: Glossy heritage blue + obsidian navy + Ford Racing blue & crimson/gold accents
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0e2d8a');
      bg.addColorStop(0.55, '#091a52');
      bg.addColorStop(1, '#040a21');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(59,130,246,0.16)';
      ctx.lineWidth = 2;
      for (let x = -h; x < w + h; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h * 0.65, h);
        ctx.stroke();
      }

      // Ford Racing blue & crimson lower kinetic ribbon
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.lineTo(w * 0.85, h * 0.66);
      ctx.lineTo(w, h * 0.54);
      ctx.lineTo(w, h * 0.72);
      ctx.lineTo(0, h * 0.88);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.84);
      ctx.lineTo(w * 0.88, h * 0.72);
      ctx.lineTo(w, h * 0.62);
      ctx.lineTo(w, h * 0.68);
      ctx.lineTo(0, h * 0.88);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'italic 800 92px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ORACLE', w * 0.44, h * 0.46);
      break;
    }

    case 'silver': {
      // Mercedes W17: Liquid silver + deep black striping + glowing Petronas teal ribbon
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.26, h * 0.94);
      ctx.bezierCurveTo(w * 0.5, h * 0.54, w * 0.7, h * 0.2, w, h * 0.12);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.18, h);
      ctx.closePath();
      ctx.fill();

      // Crisp black shoulder striping
      ctx.fillStyle = '#0f141c';
      ctx.fillRect(0, h * 0.08, w * 0.72, 18);
      ctx.fillRect(0, h * 0.14, w * 0.52, 10);

      // Iconic Petronas teal flowing aero ribbon
      ctx.strokeStyle = accent;
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.64);
      ctx.bezierCurveTo(w * 0.3, h * 0.58, w * 0.56, h * 0.28, w, h * 0.24);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.56);
      ctx.bezierCurveTo(w * 0.3, h * 0.5, w * 0.56, h * 0.2, w, h * 0.16);
      ctx.stroke();

      // Micro star pattern on dark rear flank
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      for (const [sx, sy] of [
        [0.66, 0.62],
        [0.74, 0.76],
        [0.82, 0.56],
        [0.89, 0.7],
        [0.94, 0.52],
      ]) {
        ctx.beginPath();
        ctx.arc(w * sx, h * sy, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'emerald': {
      // Aston Martin AMR26: British Racing Green + lime/yellow framing + Aramco blue stripe
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.42, h);
      ctx.lineTo(w * 0.78, h * 0.26);
      ctx.lineTo(w, h * 0.2);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Twin crisp lime/yellow heritage racing lines
      ctx.fillStyle = accent;
      ctx.fillRect(0, h * 0.14, w * 0.9, 18);
      ctx.beginPath();
      ctx.moveTo(w * 0.03, h * 0.72);
      ctx.lineTo(w * 0.58, h * 0.72);
      ctx.lineTo(w * 0.88, h * 0.14);
      ctx.lineTo(w * 0.95, h * 0.14);
      ctx.lineTo(w * 0.64, h * 0.81);
      ctx.lineTo(w * 0.03, h * 0.81);
      ctx.closePath();
      ctx.fill();

      // Aramco blue rear wing & flank accent ribbon
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(w * 0.62, h * 0.84);
      ctx.lineTo(w * 0.98, h * 0.18);
      ctx.lineTo(w, h * 0.28);
      ctx.lineTo(w * 0.7, h * 0.88);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'alpine': {
      // Alpine A526: French blue + bold BWT pink slashes + exposed carbon black
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.54, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.32, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.42, 0);
      ctx.lineTo(w * 0.57, 0);
      ctx.lineTo(w * 0.35, h);
      ctx.lineTo(w * 0.2, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(w * 0.58, 0);
      ctx.lineTo(w * 0.61, 0);
      ctx.lineTo(w * 0.39, h);
      ctx.lineTo(w * 0.36, h);
      ctx.closePath();
      ctx.fill();

      // Iconic BWT pink triple speed slashes
      ctx.fillStyle = accent;
      for (let i = 0; i < 3; i++) {
        const bx = w * (0.68 + i * 0.085);
        ctx.beginPath();
        ctx.moveTo(bx + 24, h * 0.2);
        ctx.lineTo(bx + 54, h * 0.2);
        ctx.lineTo(bx + 18, h * 0.68);
        ctx.lineTo(bx - 12, h * 0.68);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'heritage': {
      // Williams FW48: Glossy navy blue + light-blue touches + copper Duracell trim
      const bands: Array<[number, number, string]> = [
        [0.12, 0.24, accent],
        [0.26, 0.32, '#f8fafc'],
        [0.64, 0.72, accent],
      ];
      for (const [y0, y1, col] of bands) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, h * y0);
        ctx.lineTo(w * 0.78, h * y0);
        ctx.lineTo(w * 0.96, h * (y0 - 0.08));
        ctx.lineTo(w * 0.96, h * (y1 - 0.08));
        ctx.lineTo(w * 0.78, h * y1);
        ctx.lineTo(0, h * y1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.68, h * 0.74);
      ctx.lineTo(w, h * 0.26);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.54, h);
      ctx.closePath();
      ctx.fill();

      // Subtle copper Duracell stripe echoing the airbox battery
      ctx.fillStyle = '#c87d32';
      ctx.fillRect(w * 0.68, h * 0.04, w * 0.22, 22);
      break;
    }

    case 'carbon': {
      // Haas VF-26: White base + sharp black & crimson red + Gazoo Racing inspired bar
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.38, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.16, h);
      ctx.closePath();
      ctx.fill();
      drawCarbonBand(ctx, w, h);

      // Bold TGR red angular slash
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.32, 0);
      ctx.lineTo(w * 0.42, 0);
      ctx.lineTo(w * 0.2, h);
      ctx.lineTo(w * 0.1, h);
      ctx.closePath();
      ctx.fill();

      // TGR inspired red/white badge block
      ctx.fillStyle = accent;
      ctx.fillRect(w * 0.56, h * 0.24, 118, 42);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'italic 800 32px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TGR', w * 0.56 + 59, h * 0.24 + 22);
      break;
    }

    case 'cobalt': {
      // Racing Bulls VCARB 03: Glossy deeper Ford Racing blue + crisp white + vivid red accents
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.22);
      ctx.lineTo(w * 0.68, h * 0.04);
      ctx.lineTo(w, h * 0.12);
      ctx.lineTo(w, h * 0.56);
      ctx.lineTo(0, h * 0.68);
      ctx.closePath();
      ctx.fill();

      // Ford Racing deep blue lower swoop
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.58);
      ctx.quadraticCurveTo(w * 0.48, h * 0.48, w, h * 0.34);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Sharp red racing trim stripe
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.56);
      ctx.quadraticCurveTo(w * 0.48, h * 0.46, w, h * 0.32);
      ctx.lineTo(w, h * 0.38);
      ctx.quadraticCurveTo(w * 0.48, h * 0.52, 0, h * 0.62);
      ctx.closePath();
      ctx.fill();

      // Clean blue rear diagonal slash
      ctx.fillStyle = '#07225e';
      ctx.beginPath();
      ctx.moveTo(w * 0.72, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w * 0.88, h * 0.32);
      ctx.lineTo(w * 0.62, h * 0.32);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'volt': {
      // Audi R26: Titanium/silver front, bold black carbon rear, striking Audi lava red diagonal split
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.48, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.24, h);
      ctx.closePath();
      ctx.fill();

      // Iconic lava-red Audi wedge slashing across sidepod
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.38, 0);
      ctx.lineTo(w * 0.52, 0);
      ctx.lineTo(w * 0.28, h);
      ctx.lineTo(w * 0.14, h);
      ctx.closePath();
      ctx.fill();

      // Second crisp lava-red trailing ribbon
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.74, 0);
      ctx.lineTo(w * 0.82, 0);
      ctx.lineTo(w * 0.58, h);
      ctx.lineTo(w * 0.5, h);
      ctx.closePath();
      ctx.fill();

      // Subtle four interlocked geometric rings motif on rear black deck
      ctx.strokeStyle = 'rgba(241,245,249,0.75)';
      ctx.lineWidth = 6;
      for (let r = 0; r < 4; r++) {
        ctx.beginPath();
        ctx.arc(w * 0.76 + r * 30, h * 0.34, 22, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'cadillac': {
      // Cadillac MAC-26: Half-and-half crisp black & white split with geometric chevron pattern!
      ctx.fillStyle = side === 'right' ? '#f1f5f9' : '#101318';
      ctx.fillRect(0, 0, w, h);

      const oppColor = side === 'right' ? '#101318' : '#f1f5f9';
      const chevColor = side === 'right' ? 'rgba(16,19,24,0.16)' : 'rgba(241,245,249,0.16)';

      // Bold angled chevron-inspired diagonal rear split
      ctx.fillStyle = oppColor;
      ctx.beginPath();
      ctx.moveTo(w * 0.56, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.32, h);
      ctx.closePath();
      ctx.fill();

      // Repeating sharp V-chevron texture marks across mid-flank
      ctx.fillStyle = chevColor;
      for (let i = 0; i < 6; i++) {
        const cx = w * (0.06 + i * 0.085);
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx + 28, 0);
        ctx.lineTo(cx + 76, h * 0.5);
        ctx.lineTo(cx + 28, h);
        ctx.lineTo(cx, h);
        ctx.lineTo(cx + 48, h * 0.5);
        ctx.closePath();
        ctx.fill();
      }

      // Thin polished chrome dividing rail
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(w * 0.54, 0);
      ctx.lineTo(w * 0.565, 0);
      ctx.lineTo(w * 0.325, h);
      ctx.lineTo(w * 0.3, h);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'valkyrie':
    default: {
      // Valkyrie GP: Emerald green shifting smoothly into electric teal & sapphire blue
      const gb = ctx.createLinearGradient(0, 0, w, h);
      gb.addColorStop(0, '#00c464');
      gb.addColorStop(0.45, '#00a859');
      gb.addColorStop(0.75, '#0284c7');
      gb.addColorStop(1, '#0b3b8c');
      ctx.fillStyle = gb;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.52, 0);
      ctx.lineTo(w * 0.555, 0);
      ctx.lineTo(w * 0.255, h);
      ctx.lineTo(w * 0.22, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(0, h - 24, w, 14);
      break;
    }
  }

  // Subtle top lip accent stripe
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, 0, w, 12);
  ctx.globalAlpha = 1;

  drawSheenAndSeams(ctx, w, h);
  ctx.restore();

  // Crisp left-to-right team badge & chassis tag (never mirrored!)
  const badgeX = side === 'right' ? 62 : w - 340;
  const darkBadgeTeam = team.id === 'cadillac' ? side === 'left' : team.id === 'carbon' || team.id === 'cobalt';
  const badgeInk = team.id === 'cadillac'
    ? side === 'right'
      ? '#0f172a'
      : '#f8fafc'
    : darkBadgeTeam
      ? secondaryInk
      : primaryInk;

  ctx.save();
  ctx.font = 'italic 800 96px "Chakra Petch", sans-serif';
  ctx.textAlign = side === 'right' ? 'left' : 'right';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = badgeInk === '#0f172a' ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.48)';
  ctx.strokeText(team.code, side === 'right' ? 64 : w - 64, h * 0.46);
  ctx.fillStyle = badgeInk;
  ctx.fillText(team.code, side === 'right' ? 64 : w - 64, h * 0.46);

  ctx.fillStyle = accent;
  ctx.fillRect(badgeX, h * 0.62, 236, 8);
  ctx.font = '700 32px "Chakra Petch", sans-serif';
  ctx.fillStyle = badgeInk;
  ctx.globalAlpha = 0.9;
  const subLabel = `${team.chassisCode ?? team.code} · #${team.number}`;
  ctx.fillText(subLabel, side === 'right' ? 64 : w - 64, h * 0.72);
  ctx.restore();

  // Large subtle watermark number toward rear
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 800 205px "Chakra Petch", sans-serif';
  ctx.textAlign = side === 'right' ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(team.number), side === 'right' ? w - 52 : 52, h * 0.56);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createBarrierTexture(baseHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(314);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 128);

  // Guardrail / Tecpro horizontal ribs
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 28, 512, 8);
  ctx.fillRect(0, 68, 512, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 36, 512, 4);
  ctx.fillRect(0, 78, 512, 4);

  // Concrete panel vertical seams & slight bottom grime
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + 3, 0, 2, 128);
  }
  const grime = ctx.createLinearGradient(0, 70, 0, 128);
  grime.addColorStop(0, 'rgba(0,0,0,0)');
  grime.addColorStop(1, 'rgba(15,15,15,0.34)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 70, 512, 58);

  // Vertical rainwater erosion streaks & weathering grime along concrete/Tecpro faces
  for (let x = 0; x < 512; x += 4) {
    const streak = tileableErosionNoise(x / 512, 0.25, 8, 3, 613);
    if (streak > 0.54) {
      const sg = ctx.createLinearGradient(0, 0, 0, 128);
      sg.addColorStop(0, `rgba(18,20,24,${((streak - 0.52) * 0.42).toFixed(3)})`);
      sg.addColorStop(0.65, `rgba(18,20,24,${((streak - 0.52) * 0.16).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(18,20,24,0.0)');
      ctx.fillStyle = sg;
      ctx.fillRect(x, 0, 3 + Math.round(rand() * 3), 128);
    }
  }

  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rand() * 512, rand() * 128, 3, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

export function createRunoffTexture(baseHex: string, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const rand = seededRand(515);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Multi-octave erosion washouts carved across gravel traps (damp sediment gullies + sunlit pebble crests)
  const rImg = ctx.getImageData(0, 0, size, size);
  const rd = rImg.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const e = tileableErosionNoise(x / size, v, 5, 4, 515);
      const lift = (e - 0.5) * 46;
      rd[idx] = Math.max(0, Math.min(255, rd[idx] + lift));
      rd[idx + 1] = Math.max(0, Math.min(255, rd[idx + 1] + lift * 0.94));
      rd[idx + 2] = Math.max(0, Math.min(255, rd[idx + 2] + lift * 0.85));
    }
  }
  ctx.putImageData(rImg, 0, 0);

  // Rich raked gravel / pebble runoff trap texture with subtle depth ridges
  for (let i = 0; i < 5200; i++) {
    const shade = rand();
    ctx.fillStyle = shade > 0.58 ? 'rgba(255,248,230,0.16)' : shade > 0.25 ? 'rgba(72,58,42,0.18)' : 'rgba(20,16,12,0.22)';
    const sz = 1 + Math.floor(rand() * 3);
    ctx.fillRect(rand() * size, rand() * size, sz, sz);
  }

  // Subtle raked gravel ridges parallel to the track
  for (let x = 0; x < size; x += 14) {
    ctx.fillStyle = x % 28 === 0 ? 'rgba(0,0,0,0.085)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, 0, 5, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

export function createPitFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Sky-reflecting architectural curtain glass gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#1e3a5f');
  grad.addColorStop(0.42, '#2d5c88');
  grad.addColorStop(0.55, '#12263d');
  grad.addColorStop(1.0, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  // Subtle warm interior lounge glow in alternating bays
  for (let x = 0; x < 512; x += 64) {
    if ((x / 64) % 2 === 0) {
      const glow = ctx.createLinearGradient(x, 60, x, 128);
      glow.addColorStop(0, 'rgba(251,191,36,0.0)');
      glow.addColorStop(1, 'rgba(251,191,36,0.22)');
      ctx.fillStyle = glow;
      ctx.fillRect(x + 4, 60, 56, 68);
    }
    // Crisp dark steel window mullions
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(x, 0, 4, 128);
  }
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 62, 512, 5);
  ctx.fillRect(0, 0, 512, 6);
  ctx.fillRect(0, 122, 512, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

export function createWheelRimTexture(): THREE.CanvasTexture {
  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, size, size);

  // Deep machined outer barrel
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fillStyle = '#242a36';
  ctx.fill();

  // 10 crisp aero wheel cover spokes
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#4b5563' : '#2d3544';
    ctx.fillRect(-10, 26, 20, 84);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-2, 32, 3, 72);
    ctx.restore();
  }

  // Dark inner brake rotor void & center lock collar
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fillStyle = '#0f131a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Outer metallic lip ring
  ctx.beginPath();
  ctx.arc(cx, cy, 112, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(226,232,240,0.42)';
  ctx.lineWidth = 6;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingFacadeTexture(
  maxAniso: number,
  isNight: boolean,
  neonHex = '#38bdf8'
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const rand = seededRand(isNight ? 314 : 271);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const eCtx = emCanvas.getContext('2d')!;

  // Base architectural concrete/glass tint
  ctx.fillStyle = isNight ? '#1b2434' : '#cbd5e1';
  ctx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Refined architectural curtain wall grid
  const cols = 8;
  const rows = 22;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = isNight ? 'rgba(8,12,20,0.82)' : 'rgba(51,65,85,0.25)';
    ctx.fillRect(0, r * rh, w, 4);
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + 4;
      const wy = r * rh + 6;
      const ww = cw - 8;
      const wh = rh - 10;
      const litRoll = rand();

      if (isNight) {
        ctx.fillStyle = '#0c1322';
        ctx.fillRect(wx, wy, ww, wh);
        if (litRoll > 0.64) {
          const glowCol = litRoll > 0.90 ? neonHex : litRoll > 0.78 ? '#fde68a' : '#bae6fd';
          ctx.fillStyle = glowCol;
          ctx.globalAlpha = 0.76;
          ctx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
          ctx.globalAlpha = 1;
          eCtx.fillStyle = glowCol;
          eCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
        }
      } else {
        ctx.fillStyle = litRoll > 0.55 ? '#64748b' : '#475569';
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = 'rgba(226,232,240,0.24)';
        ctx.fillRect(wx + 1, wy + 1, ww * 0.42, wh - 2);
      }
    }
  }

  // Ground-floor lobby band
  ctx.fillStyle = isNight ? '#0a0f18' : '#334155';
  ctx.fillRect(0, h - 24, w, 24);
  if (isNight) {
    ctx.fillStyle = neonHex;
    ctx.fillRect(0, h - 26, w, 3);
    eCtx.fillStyle = neonHex;
    eCtx.fillRect(0, h - 26, w, 3);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(maxAniso, 4);

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = Math.min(maxAniso, 4);

  return { map, emissiveMap };
}

/** Sunlit Belle Époque / Riviera hillside apartment facades with shutters, balconies & cornices. */
export function createRivieraFacadeTexture(
  maxAniso: number,
  isNight: boolean
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const eCtx = emCanvas.getContext('2d')!;

  const rand = seededRand(8801);
  // Warm plaster stucco base (tinted per-instance by palette)
  ctx.fillStyle = isNight ? '#334155' : '#f4ece0';
  ctx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  const cols = 6;
  const rows = 10;
  const cw = w / cols;
  const rh = h / rows;

  // Subtle horizontal floor cornices & plaster bands
  for (let r = 0; r < rows; r++) {
    const ry = r * rh;
    ctx.fillStyle = isNight ? 'rgba(15,23,42,0.75)' : 'rgba(120,98,78,0.28)';
    ctx.fillRect(0, ry, w, 4);
    ctx.fillStyle = isNight ? 'rgba(71,85,105,0.25)' : 'rgba(255,250,240,0.55)';
    ctx.fillRect(0, ry + 4, w, 2);

    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 9;
      const wy = ry + 11;
      const ww = cw - 18;
      const wh = rh - 21;
      const shutterCol = r % 2 === 0 ? '#4d6f62' : '#6c7a89';
      const litRoll = rand();

      // Shutters flanking each tall French window
      if (!isNight) {
        ctx.fillStyle = shutterCol;
        ctx.fillRect(wx - 4, wy, 4, wh);
        ctx.fillRect(wx + ww, wy, 4, wh);
      }

      // Window recess & pane
      ctx.fillStyle = isNight ? '#0f172a' : '#2d3f52';
      ctx.fillRect(wx, wy, ww, wh);

      if (isNight && litRoll > 0.56) {
        const glow = litRoll > 0.85 ? '#fef08a' : '#fed7aa';
        ctx.fillStyle = glow;
        ctx.globalAlpha = 0.78;
        ctx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
        ctx.globalAlpha = 1;
        eCtx.fillStyle = glow;
        eCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      } else if (!isNight) {
        // Sky reflection tint + crisp white mullion cross
        ctx.fillStyle = 'rgba(186,230,253,0.26)';
        ctx.fillRect(wx + 1, wy + 1, ww * 0.45, wh - 2);
        ctx.fillStyle = 'rgba(248,250,252,0.55)';
        ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        ctx.fillRect(wx, wy + wh * 0.5 - 1, ww, 2);
      }

      // Wrought-iron balcony railing across bottom third
      ctx.fillStyle = isNight ? 'rgba(15,23,42,0.9)' : 'rgba(51,65,85,0.65)';
      ctx.fillRect(wx - 3, wy + wh - 6, ww + 6, 2);
      ctx.fillRect(wx - 3, wy + wh - 1, ww + 6, 3);
      for (let bx = wx - 1; bx <= wx + ww; bx += 5) {
        ctx.fillRect(bx, wy + wh - 6, 1.5, 6);
      }
    }
  }

  // Ground-floor arched stone arcade / shopfront
  ctx.fillStyle = isNight ? '#1e293b' : '#b8a894';
  ctx.fillRect(0, h - 38, w, 38);
  for (let c = 0; c < 4; c++) {
    const ax = c * (w / 4) + 12;
    ctx.fillStyle = isNight ? '#3b2f1e' : '#3d342c';
    ctx.fillRect(ax, h - 28, w / 4 - 24, 28);
    if (isNight) {
      eCtx.fillStyle = '#fde68a';
      eCtx.globalAlpha = 0.5;
      eCtx.fillRect(ax + 2, h - 26, w / 4 - 28, 22);
      eCtx.globalAlpha = 1;
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(maxAniso, 4);

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = Math.min(maxAniso, 4);

  return { map, emissiveMap };
}

/** Sunlit turquoise-to-sapphire Mediterranean water surface with seamless wrap-around ripples. */
export function createMediterraneanWaterTexture(maxAniso: number, isWet: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Uniform base avoids any visible tile-edge seam across the wide bay!
  ctx.fillStyle = isWet ? '#184256' : '#006d9c';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRand(4419);
  const drawWrappedEllipse = (x: number, y: number, rw: number, rh: number, rot: number) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px + rw < 0 || px - rw > size || py + rw < 0 || py - rw > size) continue;
        ctx.beginPath();
        ctx.ellipse(px, py, rw * 0.5, rh * 0.5, rot, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // Broad subtle turquoise & deep sapphire swells (wrapped seamlessly)
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rw = 65 + rand() * 110;
    const rh = 24 + rand() * 44;
    ctx.fillStyle = rand() > 0.48
      ? isWet
        ? 'rgba(38,94,118,0.16)'
        : 'rgba(0,145,190,0.18)'
      : 'rgba(2,56,112,0.16)';
    drawWrappedEllipse(x, y, rw, rh, (rand() - 0.5) * 0.35);
  }

  // Crisp sunlit crest patches & caustic shimmer
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rw = 14 + rand() * 48;
    const rh = 2.2 + rand() * 5.2;
    const bright = rand() > 0.6;
    ctx.fillStyle = bright
      ? isWet
        ? 'rgba(186,230,253,0.10)'
        : 'rgba(165,235,255,0.20)'
      : 'rgba(1,48,96,0.18)';
    drawWrappedEllipse(x, y, rw, rh, (rand() - 0.5) * 0.22);
  }

  // Fine shimmering wave lines
  ctx.strokeStyle = isWet ? 'rgba(224,242,254,0.08)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 14 + rand() * 32;
    const dip = -2.2 + rand() * 4.4;
    for (const ox of [-size, 0, size]) {
      const px = x + ox;
      if (px + len < 0 || px > size) continue;
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.quadraticCurveTo(px + len * 0.5, y + dip, px + len, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(30, 30);
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Bright cyan Olympic swimming pool texture with crisp lane lines & caustic sparkle. */
export function createPoolWaterTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(0, 0, size, size);

  // Subtle ceramic tile grid
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Olympic swimming lane stripes
  const lanes = 6;
  ctx.fillStyle = 'rgba(12,74,110,0.55)';
  for (let l = 1; l < lanes; l++) {
    const lx = (l / lanes) * size;
    ctx.fillRect(lx - 2, 16, 4, size - 32);
    ctx.fillRect(lx - 8, 16, 16, 4);
    ctx.fillRect(lx - 8, size - 20, 16, 4);
  }

  // Luminous sunlit caustic ripples
  const rand = seededRand(9021);
  for (let i = 0; i < 65; i++) {
    ctx.strokeStyle = 'rgba(224,242,254,0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 6 + rand() * 14, 0, Math.PI * 1.15);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Sun-bleached limestone masonry texture for Monaco harbor seawalls & quays. */
export function createStoneQuayTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c9bfae';
  ctx.fillRect(0, 0, w, h);

  const rand = seededRand(7123);
  const rows = 5;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 24;
    for (let x = -32; x < w + 32; x += 48) {
      const shade = Math.round(182 + (rand() - 0.5) * 32);
      ctx.fillStyle = `rgb(${shade}, ${shade - 10}, ${shade - 24})`;
      ctx.fillRect(x + offset + 1, r * rh + 1, 46, rh - 2);
    }
    ctx.fillStyle = 'rgba(71,65,55,0.38)';
    ctx.fillRect(0, r * rh, w, 2);
  }

  // Dark tidal waterline stain along the bottom edge
  const tide = ctx.createLinearGradient(0, h * 0.6, 0, h);
  tide.addColorStop(0, 'rgba(30,41,59,0)');
  tide.addColorStop(1, 'rgba(22,52,64,0.58)');
  ctx.fillStyle = tide;
  ctx.fillRect(0, h * 0.6, w, h * 0.4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Iconic Monaco Grand Prix alternating crimson/white ribbed Armco street-circuit barrier. */
export function createMonacoBarrierTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const segW = 128;
  for (let x = 0; x < w; x += segW) {
    const isRed = (x / segW) % 2 === 0;
    ctx.fillStyle = isRed ? '#c81e1e' : '#f1f5f9';
    ctx.fillRect(x, 0, segW, h);

    // Subtle steel panel join seam
    ctx.fillStyle = 'rgba(15,23,42,0.28)';
    ctx.fillRect(x, 0, 3, h);
  }

  // Dual corrugated Armco guard-rail horizontal ribs & dark shadow grooves
  for (const ry of [24, 64, 102]) {
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(0, ry - 4, w, 5);
    ctx.fillStyle = 'rgba(15,23,42,0.34)';
    ctx.fillRect(0, ry + 1, w, 6);
  }

  // Concrete base kerb strip at bottom
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, h - 18, w, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Lush mowed English countryside turf texture with subtle diagonal lawn striping. */
export function createSilverstoneGroundTexture(maxAniso: number, baseHex: string, accentHex: string): THREE.CanvasTexture {
  const size = 512;
  const rand = seededRand(4021);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle mowed British Grand Prix airfield striping
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.24;
  for (let x = -size; x < size * 2; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 32 + size * 0.25, size);
    ctx.lineTo(x + size * 0.25, size);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Natural summer meadow texture variation
  for (let i = 0; i < 42; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 36 + rand() * 88;
    const lighter = rand() > 0.45;
    const g = ctx.createRadialGradient(px, py, rad * 0.1, px, py, rad);
    g.addColorStop(0, lighter ? 'rgba(134,185,96,0.16)' : 'rgba(26,56,28,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 7500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 2.8;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(x, y, w, w);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

/** Weathered former-RAF concrete airfield runway with centerlines & threshold piano keys. */
export function createRunwayTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 1024;
  const rand = seededRand(1948);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#9aa0a6';
  ctx.fillRect(0, 0, w, h);

  // Subtle weathered concrete slabs
  for (let y = 0; y < h; y += 64) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, w, 64);
    ctx.fillStyle = 'rgba(30,41,59,0.22)';
    ctx.fillRect(0, y, w, 2);
  }
  // Vertical expansion joints & tire weathering
  ctx.fillStyle = 'rgba(30,41,59,0.16)';
  ctx.fillRect(w * 0.5 - 1, 0, 2, h);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.06)';
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 4, 3 + rand() * 6);
  }

  // Painted runway edge lines
  ctx.fillStyle = 'rgba(241,245,249,0.82)';
  ctx.fillRect(14, 0, 6, h);
  ctx.fillRect(w - 20, 0, 6, h);

  // Threshold piano-key stripes at both ends
  for (const ty of [22, h - 86]) {
    for (let sx = 34; sx < w - 42; sx += 24) {
      if (Math.abs(sx + 6 - w * 0.5) < 12) continue;
      ctx.fillRect(sx, ty, 12, 64);
    }
  }

  // Dashed runway centerline
  for (let y = 128; y < h - 128; y += 84) {
    ctx.fillRect(w * 0.5 - 5, y, 10, 44);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

/** Silverstone British GP ribbed Armco/concrete wall with crisp Union-blue & white motorsport trim. */
export function createSilverstoneBarrierTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#dde3ea';
  ctx.fillRect(0, 0, w, h);

  // Iconic Silverstone dark-royal-blue upper band & subtle red motorsport accent line
  ctx.fillStyle = '#0c3b7a';
  ctx.fillRect(0, 0, w, 30);
  ctx.fillStyle = '#c81e1e';
  ctx.fillRect(0, 30, w, 7);

  // Panel seams & corrugated steel guard ribs
  for (let x = 0; x < w; x += 128) {
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.fillRect(x, 0, 3, h);
  }
  for (const ry of [54, 84]) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, ry - 3, w, 4);
    ctx.fillStyle = 'rgba(15,23,42,0.25)';
    ctx.fillRect(0, ry + 1, w, 5);
  }
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, h - 18, w, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Procedural vertical grooved tree bark texture for oak, poplar, and pine trunks. */
export function createBarkTexture(maxAniso: number, baseHex = '#523b2a'): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(1217);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Vertical bark furrows & mossy ridges
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    const width = 2 + rand() * 6;
    const dark = rand() > 0.4;
    ctx.fillStyle = dark ? 'rgba(20, 12, 6, 0.34)' : 'rgba(130, 102, 76, 0.24)';
    ctx.fillRect(x, 0, width, h);
    // Wrap edge for seamless tiling
    if (x + width > w) ctx.fillRect(x - w, 0, width, h);
  }
  for (let i = 0; i < 180; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.85 ? 'rgba(68, 92, 48, 0.22)' : 'rgba(15, 8, 4, 0.25)';
    ctx.fillRect(x, y, 2 + rand() * 5, 14 + rand() * 28);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Procedural ringed Mediterranean date-palm trunk bark texture. */
export function createPalmBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(8821);

  ctx.fillStyle = '#73573d';
  ctx.fillRect(0, 0, w, h);

  // Classic diamond/ringed leaf-scar bands climbing the palm trunk
  for (let y = 0; y < h; y += 10) {
    ctx.fillStyle = 'rgba(42, 28, 16, 0.42)';
    ctx.fillRect(0, y, w, 3.5);
    ctx.fillStyle = 'rgba(158, 128, 94, 0.34)';
    ctx.fillRect(0, y + 3.5, w, 2.5);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(54, 38, 22, 0.26)' : 'rgba(138, 110, 78, 0.2)';
      ctx.fillRect(x + ((y / 10) % 2) * 8, y + 4, 8, 5);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.5);
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Procedural stippled leafy canopy texture (greyscale-biased neutral-light green so instance tints stay lush). */
export function createFoliageTexture(maxAniso: number, isConifer: boolean): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(isConifer ? 5519 : 3347);

  // Deep interior shadow base so leaf clusters pop with 3D depth
  ctx.fillStyle = isConifer ? '#707d6d' : '#7b8774';
  ctx.fillRect(0, 0, size, size);

  const count = isConifer ? 680 : 540;
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const lum = 148 + Math.floor(rand() * 98);
    const r = Math.max(85, Math.min(255, Math.floor(lum * (isConifer ? 0.88 : 0.94))));
    const g = Math.max(100, Math.min(255, lum));
    const b = Math.max(80, Math.min(255, Math.floor(lum * (isConifer ? 0.82 : 0.78))));
    ctx.fillStyle = `rgb(${r},${g},${b})`;

    if (isConifer) {
      // Needle fan clusters
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI * 2);
      ctx.fillRect(-1.5, -7, 3, 14);
      ctx.rotate(0.5);
      ctx.fillRect(-1.2, -6, 2.4, 12);
      ctx.restore();
    } else {
      // Overlapping broadleaf oval clusters
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + rand() * 7, 3.5 + rand() * 5, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle dark ambient-occlusion leaf pockets
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = 'rgba(18, 28, 16, 0.24)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 3 + rand() * 6, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Alpha-cutout feathery Mediterranean palm frond texture with central rib and radiating serrated leaflets. */
export function createPalmFrondTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(4411);
  ctx.clearRect(0, 0, w, h);

  // Tapered central spine (rachis)
  const spineGrad = ctx.createLinearGradient(0, h, 0, 0);
  spineGrad.addColorStop(0, '#c8d88a');
  spineGrad.addColorStop(0.5, '#dbe69f');
  spineGrad.addColorStop(1, '#a9c973');
  ctx.fillStyle = spineGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 4.2, h);
  ctx.lineTo(w * 0.5 + 4.2, h);
  ctx.lineTo(w * 0.5 + 1.0, 4);
  ctx.lineTo(w * 0.5 - 1.0, 4);
  ctx.closePath();
  ctx.fill();

  // Individual feathery leaflet blades along both sides of the spine
  for (let i = 0; i < 24; i++) {
    const t = i / 23; // 0 = base near trunk, 1 = tip
    const y = h - 10 - t * (h - 22);
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const leafLen = 18 + envelope * 44;
    const width = 4.2 + envelope * 3.0;
    const shade = 195 + Math.floor(rand() * 55);
    const leafCol = `rgb(${Math.floor(shade * 0.78)}, ${shade}, ${Math.floor(shade * 0.7)})`;
    const darkRib = `rgb(${Math.floor(shade * 0.6)}, ${Math.floor(shade * 0.8)}, ${Math.floor(shade * 0.52)})`;

    for (const side of [-1, 1]) {
      const tipX = w * 0.5 + side * leafLen;
      const tipY = y - (14 + t * 22);
      const midX = w * 0.5 + side * leafLen * 0.55;
      const midY = y - (5 + t * 10);

      ctx.fillStyle = leafCol;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y + width * 0.45);
      ctx.quadraticCurveTo(midX, midY - width * 0.6, tipX, tipY);
      ctx.quadraticCurveTo(midX, midY + width * 0.55, w * 0.5, y - width * 0.4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = darkRib;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y);
      ctx.quadraticCurveTo(midX, midY, tipX, tipY);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Sleek wispy aerodynamic spray mist sprite for translucent rooster-tail plumes and lockup smoke. */
export function createSprayMistTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(9901);
  ctx.clearRect(0, 0, size, size);

  // Wispy feathered tendrils radiating softly from core for realistic motion mist
  for (let i = 0; i < 9; i++) {
    const ox = size * 0.5 + (rand() - 0.5) * 34;
    const oy = size * 0.5 + (rand() - 0.5) * 26;
    const rad = 18 + rand() * 24;
    const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.5, 'rgba(226,238,255,0.14)');
    g.addColorStop(1, 'rgba(226,238,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const core = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.4);
  core.addColorStop(0, 'rgba(255,255,255,0.44)');
  core.addColorStop(0.55, 'rgba(224,240,255,0.12)');
  core.addColorStop(1, 'rgba(224,240,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp elongated vertical raindrop streak sprite for realistic wind-driven rainfall. */
export function createRainStreakTexture(): THREE.CanvasTexture {
  const w = 16;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(224,242,254,0)');
  grad.addColorStop(0.35, 'rgba(224,242,254,0.45)');
  grad.addColorStop(0.82, 'rgba(248,250,252,0.92)');
  grad.addColorStop(1, 'rgba(248,250,252,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(w * 0.5 - 1.5, 0, 3, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Elongated soft additive light-smear sprite for wet asphalt taillight & gantry reflections. */
export function createWetGlowTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, h * 0.48);
  grad.addColorStop(0, 'rgba(255,255,255,0.88)');
  grad.addColorStop(0.32, 'rgba(255,255,255,0.34)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(0.55, 1.0);
  ctx.translate(-w * 0.5, -h * 0.5);
  ctx.fillStyle = grad;
  ctx.fillRect(-w, 0, w * 3, h);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp 2x2 diagonal carbon-fiber twill micro-relief height map for satin composite reflections. */
export function createCarbonBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#505050';
  ctx.fillRect(0, 0, size, size);

  const step = 8;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const phase = ((x / step) + (y / step)) % 4;
      const g = phase < 2
        ? ctx.createLinearGradient(x, y, x + step, y)
        : ctx.createLinearGradient(x, y, x, y + step);
      g.addColorStop(0, '#383838');
      g.addColorStop(0.5, '#e8e8e8');
      g.addColorStop(1, '#383838');
      ctx.fillStyle = g;
      ctx.fillRect(x + 0.5, y + 0.5, step - 1, step - 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

/** Fine directional brushed machined titanium/alloy grain for hard-surface metallic hardware. */
export function createBrushedMetalTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const rand = seededRand(8123);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = Math.round(108 + (rand() - 0.5) * 44);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 14 + rand() * 54;
    const lum = rand() > 0.5 ? 215 : 55;
    ctx.fillStyle = `rgba(${lum},${lum},${lum},0.16)`;
    ctx.fillRect(x, y, len, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Drilled and slotted F1 carbon-ceramic brake rotor disc texture with anodized center bell. */
export function createBrakeRotorTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Outer carbon-ceramic friction ring with subtle circumferential lathe wear grooves
  const ringGrad = ctx.createRadialGradient(cx, cy, size * 0.22, cx, cy, size * 0.49);
  ringGrad.addColorStop(0.0, '#1e2430');
  ringGrad.addColorStop(0.28, '#262b35');
  ringGrad.addColorStop(0.35, '#464d59');
  ringGrad.addColorStop(0.68, '#383e48');
  ringGrad.addColorStop(0.95, '#4c5361');
  ringGrad.addColorStop(1.0, '#1a1e26');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.485, 0, Math.PI * 2);
  ctx.fill();

  // Concentric swept pad scoring lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.2;
  for (let r = size * 0.31; r < size * 0.47; r += 5) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cross-drilled ventilation holes & angled cooling slots
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (let ring = 0; ring < 3; ring++) {
      const r = size * (0.315 + ring * 0.062);
      const ang = a + ring * 0.055;
      ctx.fillStyle = '#07090d';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (i % 3 === 0) {
      ctx.strokeStyle = 'rgba(8,10,14,0.88)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a + 0.09) * size * 0.295, cy + Math.sin(a + 0.09) * size * 0.295);
      ctx.lineTo(cx + Math.cos(a - 0.06) * size * 0.465, cy + Math.sin(a - 0.06) * size * 0.465);
      ctx.stroke();
    }
  }

  // Machined billet aluminum floating bobbin rotor bell + fasteners
  ctx.fillStyle = '#737d8c';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.265, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.258, 0, Math.PI * 2);
  ctx.stroke();
  for (let b = 0; b < 10; b++) {
    const a = (b / 10) * Math.PI * 2;
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * size * 0.23, cy + Math.sin(a) * size * 0.23, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d1d5db';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * size * 0.23, cy + Math.sin(a) * size * 0.23, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#0f131a';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.135, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

/** Embossed hard-surface barrier bump map (horizontal Armco steel corrugations or concrete slab joints & bolts). */
export function createBarrierBumpTexture(maxAniso: number, isArmco: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const rand = seededRand(isArmco ? 441 : 442);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  if (isArmco) {
    // Deep pressed W-beam galvanized steel corrugations
    const profile = ctx.createLinearGradient(0, 0, 0, h);
    profile.addColorStop(0.0, '#606060');
    profile.addColorStop(0.14, '#dcdcdc');
    profile.addColorStop(0.28, '#383838');
    profile.addColorStop(0.42, '#e4e4e4');
    profile.addColorStop(0.56, '#303030');
    profile.addColorStop(0.72, '#dcdcdc');
    profile.addColorStop(0.86, '#3c3c3c');
    profile.addColorStop(1.0, '#606060');
    ctx.fillStyle = profile;
    ctx.fillRect(0, 0, w, h);
    // Vertical splice plates & raised bolt rows
    for (let x = 0; x < w; x += 128) {
      ctx.fillStyle = '#202020';
      ctx.fillRect(x, 0, 4, h);
      ctx.fillStyle = '#f2f2f2';
      for (const by of [20, 56, 92]) {
        ctx.beginPath();
        ctx.arc(x + 12, by, 3.2, 0, Math.PI * 2);
        ctx.arc(x + w - 12 > w ? 0 : x + 116, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Recessed concrete jersey-barrier joints, bevelled upper lip, and tie-rod recesses
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, w, 14);
    ctx.fillStyle = '#484848';
    ctx.fillRect(0, 28, w, 6);
    ctx.fillRect(0, 68, w, 8);
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(0, 34, w, 4);
    ctx.fillRect(0, 76, w, 4);
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = '#1d1d1d';
      ctx.fillRect(x, 0, 4, h);
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(x + 4, 0, 2, h);
      for (const by of [20, 52, 98]) {
        ctx.fillStyle = '#2f2f2f';
        ctx.beginPath();
        ctx.arc(x + 32, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (let i = 0; i < 650; i++) {
    const v = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},0.06)`;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Crisp sawtooth ribbed rumble-strip relief bump map for apex kerbs. */
export function createKerbBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, size, size);

  // Bold alternating ribbed bevel ledges across the kerb profile
  for (let y = 0; y < size; y += 16) {
    const g = ctx.createLinearGradient(0, y, 0, y + 16);
    g.addColorStop(0.0, '#2e2e2e');
    g.addColorStop(0.25, '#e6e6e6');
    g.addColorStop(0.75, '#f0f0f0');
    g.addColorStop(1.0, '#2a2a2a');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, size, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Transparent Grade-1 diamond chain-link steel catch fence with horizontal tension cables. */
export function createCatchFenceTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Crisp galvanized diagonal wire diamond weave
  ctx.strokeStyle = 'rgba(203,213,225,0.68)';
  ctx.lineWidth = 2.0;
  const step = 16;
  for (let i = -h; i <= w + h; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, h);
    ctx.lineTo(i + h, 0);
    ctx.stroke();
  }

  // Heavy horizontal braided steel tension cables
  ctx.fillStyle = 'rgba(226,232,240,0.88)';
  for (const cy of [4, 34, 64, 94, 122]) {
    ctx.fillRect(0, cy, w, cy === 4 || cy === 122 ? 4 : 2.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

/** Feathered volumetric golden sunbeam / god-ray shaft texture for sunlight slicing through trees. */
export function createSunbeamTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Tapered vertical brightness fade (bright near canopy opening, dissolving softly near asphalt)
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, 'rgba(255,236,179,0)');
  vGrad.addColorStop(0.16, 'rgba(255,226,150,0.42)');
  vGrad.addColorStop(0.52, 'rgba(255,214,122,0.22)');
  vGrad.addColorStop(0.88, 'rgba(255,204,102,0.06)');
  vGrad.addColorStop(1, 'rgba(255,204,102,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft horizontal falloff + subtle dappled ray striations through leaves
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.24, 'rgba(255,255,255,0.62)');
  hGrad.addColorStop(0.42, 'rgba(255,255,255,1.0)');
  hGrad.addColorStop(0.54, 'rgba(255,255,255,0.52)');
  hGrad.addColorStop(0.68, 'rgba(255,255,255,0.92)');
  hGrad.addColorStop(0.82, 'rgba(255,255,255,0.34)');
  hGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp painted autumn/forest leaf silhouette sprite for swirling slipstream trackside leaves. */
export function createLeafTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  ctx.translate(s * 0.5, s * 0.5);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.bezierCurveTo(18, -14, 22, 6, 0, 22);
  ctx.bezierCurveTo(-22, 6, -18, -14, 0, -24);
  ctx.closePath();
  ctx.fill();

  // Delicate center vein shadow for natural depth
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, 24);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural equirectangular sky + sun disc + forest canopy reflection map for mirror-gloss F1 paint. */
export function createSkyCanopyEnvTexture(opts: {
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  isNight: boolean;
  isWet: boolean;
  sunPos: [number, number, number];
}): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // 1. Rich sky-to-horizon-to-asphalt bounce gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, opts.isWet && !opts.isNight ? '#2c3d4f' : opts.skyTop);
  grad.addColorStop(0.42, opts.isWet && !opts.isNight ? '#647687' : opts.skyHorizon);
  grad.addColorStop(0.51, opts.isNight ? '#122238' : '#2a382c'); // canopy reflection band!
  grad.addColorStop(0.58, opts.isNight ? '#0e1624' : '#3a4248');
  grad.addColorStop(1.0, opts.isNight ? '#060a12' : '#1f252b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 2. Soft sky highlight cloud bands reflecting across curved carbon/clearcoat bodywork
  const rand = seededRand(4412);
  ctx.fillStyle = opts.isNight ? 'rgba(56,189,248,0.08)' : 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 18; i++) {
    const cx = rand() * w;
    const cy = 22 + rand() * 78;
    const rx = 28 + rand() * 68;
    const ry = 6 + rand() * 14;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Blazing sun disc (or bright overhead stadium/moon reflection strips at night)
  const dirX = opts.sunPos[0];
  const dirY = Math.max(0.08, opts.sunPos[1]);
  const dirZ = opts.sunPos[2];
  const len = Math.hypot(dirX, dirY, dirZ) || 1;
  const azim = Math.atan2(dirZ, dirX);
  const elev = Math.asin(Math.min(0.95, Math.max(-0.5, dirY / len)));
  const sx = ((azim / (Math.PI * 2)) + 0.5) * w;
  const sy = (0.5 - elev / Math.PI) * h;

  if (!opts.isNight) {
    const sunHalo = ctx.createRadialGradient(sx, sy, 3, sx, sy, 58);
    sunHalo.addColorStop(0, '#ffffff');
    sunHalo.addColorStop(0.16, opts.sunColor);
    sunHalo.addColorStop(0.45, 'rgba(255,205,130,0.34)');
    sunHalo.addColorStop(1, 'rgba(255,205,130,0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sx, sy, 58, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Crisp stadium floodlight specular ribbons for mirror-gloss night bodywork
    for (let i = 0; i < 6; i++) {
      const fx = ((i + 0.5) / 6) * w;
      const g = ctx.createRadialGradient(fx, 62, 2, fx, 62, 34);
      g.addColorStop(0, 'rgba(240,249,255,0.92)');
      g.addColorStop(0.35, 'rgba(125,211,252,0.36)');
      g.addColorStop(1, 'rgba(14,165,233,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx, 62, 38, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Sculpted dark forest canopy & skyline silhouette band right along horizon
  ctx.fillStyle = opts.isNight ? '#0a1322' : '#1b3120';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.54);
  for (let x = 0; x <= w; x += 8) {
    const bump =
      Math.sin(x * 0.085) * 6 +
      Math.sin(x * 0.21 + 1.3) * 4 +
      (opts.isNight ? (x % 32 < 16 ? -10 : 2) : 0);
    ctx.lineTo(x, h * 0.495 + bump);
  }
  ctx.lineTo(w, h * 0.55);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
