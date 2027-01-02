import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Converts a grayscale height canvas into a crisp tileable tangent-space normal map
 * using a Sobel filter (OpenGL +Y up convention matching Three.js TangentSpaceNormalMap).
 */
export function heightCanvasToNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength = 1.6,
  anisotropy = 4,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const ctx = srcCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Wrap-safe Sobel gradient for seamless tiling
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

      let nx = -dx;
      let ny = dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace; // Linear normal data!
  tex.anisotropy = Math.max(1, anisotropy);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeLinearRoughnessTex(
  canvas: HTMLCanvasElement,
  anisotropy = 4,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  return tex;
}

/** Multi-scale asphalt aggregate tangent-space normal map with faint rubbered tire-lane streaks. */
export function createAsphaltNormalMap(anisotropy = 4, repeatX = 1, repeatY = 24): THREE.DataTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(8123);

  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Longitudinal subtle tire polish bands smoothing the center grain
      const u = x / size;
      const laneSmooth = Math.exp(-Math.pow((u - 0.28) * 7, 2)) + Math.exp(-Math.pow((u - 0.72) * 7, 2));
      const grit = rand() * 0.72 + (Math.sin(x * 0.45) * Math.cos(y * 0.45) * 0.14 + 0.14);
      const val = Math.round(Math.max(0, Math.min(1, grit * (1 - laneSmooth * 0.34))) * 255);
      const idx = (y * size + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle macro aggregate pebbles
  for (let i = 0; i < 620; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const v = 100 + Math.floor(rand() * 140);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(px, py, 1.8, 1.8);
  }

  return heightCanvasToNormalTexture(c, 1.35, anisotropy, repeatX, repeatY);
}

/** Sculpted sawtooth rumble-strip kerb normal map matching kerb stripe spacing. */
export function createKerbNormalMap(anisotropy = 4): THREE.DataTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(3319);

  // Base flat concrete
  ctx.fillStyle = 'rgb(110,110,110)';
  ctx.fillRect(0, 0, w, h);

  // 8 bold sawtooth rumble ridges across the tile height
  const ridges = 8;
  const step = h / ridges;
  for (let i = 0; i < ridges; i++) {
    const y0 = i * step;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + step);
    g.addColorStop(0, 'rgb(245,245,245)');
    g.addColorStop(0.55, 'rgb(175,175,175)');
    g.addColorStop(0.92, 'rgb(60,60,60)');
    g.addColorStop(1, 'rgb(100,100,100)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, step);
  }

  // Painted surface micro-grit
  for (let i = 0; i < 400; i++) {
    const v = Math.floor(110 + rand() * 50);
    ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  return heightCanvasToNormalTexture(c, 2.1, anisotropy, 1, 1);
}

/** Architectural poured concrete PBR maps (normal + roughness) for pit buildings & grandstands. */
export function createConcretePbrMaps(
  anisotropy = 4,
  repeatX = 2,
  repeatY = 2
): { normalMap: THREE.DataTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const rand = seededRand(5591);

  hCtx.fillStyle = 'rgb(140,140,140)';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(198,198,198)'; // ~0.78 base roughness
  rCtx.fillRect(0, 0, size, size);

  // Subtle cast panel seams & tie-rod dimples
  hCtx.fillStyle = 'rgb(84,84,84)';
  rCtx.fillStyle = 'rgb(232,232,232)';
  for (let k = 0; k < size; k += 64) {
    hCtx.fillRect(k, 0, 2, size);
    hCtx.fillRect(0, k, size, 2);
    rCtx.fillRect(k, 0, 2, size);
    rCtx.fillRect(0, k, size, 2);
  }

  // Fine mineral pitting & slight sheen patches
  for (let i = 0; i < 1600; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const sz = 1 + rand() * 3.5;
    const hv = Math.floor(110 + rand() * 58);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.36)`;
    hCtx.fillRect(px, py, sz, sz);

    const rv = Math.floor(165 + rand() * 72);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rCtx.fillRect(px, py, sz * 1.4, sz * 1.4);
  }

  return {
    normalMap: heightCanvasToNormalTexture(hCanvas, 1.35, anisotropy, repeatX, repeatY),
    roughnessMap: makeLinearRoughnessTex(rCanvas, anisotropy, repeatX, repeatY),
  };
}

/** Embossed Armco W-beam / Tecpro safety barrier normal map. */
export function createBarrierNormalMap(anisotropy = 4, isArmco = false): THREE.DataTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(2049);

  ctx.fillStyle = 'rgb(130,130,130)';
  ctx.fillRect(0, 0, w, h);

  if (isArmco) {
    // Classic triple-rail corrugated steel Armco W-beam profile
    const bands = [0.2, 0.5, 0.8];
    for (const bf of bands) {
      const cy = bf * h;
      const g = ctx.createLinearGradient(0, cy - 16, 0, cy + 16);
      g.addColorStop(0, 'rgb(70,70,70)');
      g.addColorStop(0.5, 'rgb(245,245,245)');
      g.addColorStop(1, 'rgb(70,70,70)');
      ctx.fillStyle = g;
      ctx.fillRect(0, cy - 16, w, 32);
    }
  } else {
    // Interlocking molded Tecpro barrier block ribs
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = 'rgb(70,70,70)';
      ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = 'rgb(175,175,175)';
      ctx.fillRect(x + 8, 14, 48, h - 28);
    }
  }

  for (let i = 0; i < 450; i++) {
    const v = Math.floor(110 + rand() * 48);
    ctx.fillStyle = `rgba(${v},${v},${v},0.18)`;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  return heightCanvasToNormalTexture(c, 2.0, anisotropy, 1, 1);
}

/** Garage pit-bay epoxy tile floor PBR maps: glossy waxed tiles with matte recessed joints. */
export function createEpoxyFloorPbrMaps(
  anisotropy = 8,
  repeatX = 4,
  repeatY = 4
): { normalMap: THREE.DataTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const rand = seededRand(9042);

  hCtx.fillStyle = 'rgb(185,185,185)';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(58,58,58)'; // glossy waxed epoxy interior (~0.23 roughness)
  rCtx.fillRect(0, 0, size, size);

  // Subtle tile-to-tile micro sheen variance for organic studio reflections
  const tile = 64;
  for (let ty = 0; ty < size; ty += tile) {
    for (let tx = 0; tx < size; tx += tile) {
      const rv = Math.floor(48 + rand() * 28);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
    }
  }

  // Crisp beveled expansion joints (recessed + matte!)
  hCtx.fillStyle = 'rgb(45,45,45)';
  rCtx.fillStyle = 'rgb(205,205,205)';
  for (let k = 0; k < size; k += tile) {
    hCtx.fillRect(k, 0, 2, size);
    hCtx.fillRect(0, k, size, 2);
    rCtx.fillRect(k, 0, 2, size);
    rCtx.fillRect(0, k, size, 2);
  }

  // Faint tire scuff & micro-flake epoxy texture
  for (let i = 0; i < 650; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const hv = Math.floor(170 + rand() * 26);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.25)`;
    hCtx.fillRect(px, py, 2, 2);

    const rv = Math.floor(45 + rand() * 75);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rCtx.fillRect(px, py, 3, 2);
  }

  return {
    normalMap: heightCanvasToNormalTexture(hCanvas, 1.45, anisotropy, repeatX, repeatY),
    roughnessMap: makeLinearRoughnessTex(rCanvas, anisotropy, repeatX, repeatY),
  };
}

/** Garage architectural brushed-aluminum wall panel PBR maps. */
export function createBrushedWallPbrMaps(
  anisotropy = 4,
  repeatX = 3,
  repeatY = 1
): { normalMap: THREE.DataTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rand = seededRand(6173);

  hCtx.fillStyle = 'rgb(160,160,160)';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(138,138,138)'; // satin brushed (~0.54 roughness)
  rCtx.fillRect(0, 0, size, size);

  // Horizontal micro-brush strokes catching key light smoothly
  for (let y = 0; y < size; y += 2) {
    const hv = Math.floor(148 + rand() * 26);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.4)`;
    hCtx.fillRect(0, y, size, 1);
    const rv = Math.floor(118 + rand() * 44);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.35)`;
    rCtx.fillRect(0, y, size, 1);
  }

  // Vertical recessed architectural panel seams
  hCtx.fillStyle = 'rgb(52,52,52)';
  rCtx.fillStyle = 'rgb(212,212,212)';
  for (let x = 0; x < size; x += 64) {
    hCtx.fillRect(x, 0, 2, size);
    rCtx.fillRect(x, 0, 2, size);
  }
  // Mid-height dado groove
  hCtx.fillRect(0, size * 0.56, size, 3);
  rCtx.fillRect(0, size * 0.56, size, 3);

  return {
    normalMap: heightCanvasToNormalTexture(hCanvas, 1.5, anisotropy, repeatX, repeatY),
    roughnessMap: makeLinearRoughnessTex(rCanvas, anisotropy, repeatX, repeatY),
  };
}

/** Crisp 2x2 twill carbon-fiber tangent-space normal map for authentic F1 aero weave reflections. */
export function createCarbonNormalMap(anisotropy = 4): THREE.DataTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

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
      g.addColorStop(0, 'rgb(90,90,90)');
      g.addColorStop(0.5, 'rgb(230,230,230)');
      g.addColorStop(1, 'rgb(90,90,90)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  return heightCanvasToNormalTexture(c, 1.25, anisotropy, 6, 6);
}
