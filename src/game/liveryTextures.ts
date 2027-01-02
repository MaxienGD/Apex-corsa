import * as THREE from 'three';
import { PaintFinish, TeamLivery } from './types';
import { buildLiveryTextureKey } from './livery';

export interface LiveryTextureBundle {
  key: string;
  sidepodRight: THREE.CanvasTexture;
  sidepodLeft: THREE.CanvasTexture;
  sidepodRoughRight: THREE.CanvasTexture;
  sidepodRoughLeft: THREE.CanvasTexture;
  engineRight: THREE.CanvasTexture;
  engineLeft: THREE.CanvasTexture;
  noseMap: THREE.CanvasTexture;
  noseRoughMap: THREE.CanvasTexture;
  rearWingFlap: THREE.CanvasTexture;
  rearWingEndplateRight: THREE.CanvasTexture;
  rearWingEndplateLeft: THREE.CanvasTexture;
  wheelCover: THREE.CanvasTexture;
  finNumber: THREE.CanvasTexture;
  noseNumber: THREE.CanvasTexture;
  dispose: () => void;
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
  return lum > 0.6 ? '#0f172a' : '#f8fafc';
}

function grayByte(val: number): string {
  const b = Math.max(8, Math.min(245, Math.round(val * 255)));
  return `rgb(${b},${b},${b})`;
}

function finishBaseRoughness(finish: PaintFinish | undefined, fallback: number): number {
  switch (finish) {
    case 'matte':
      return 0.52;
    case 'satin':
      return 0.31;
    case 'metallic':
      return 0.19;
    case 'gloss':
      return 0.14;
    default:
      return fallback;
  }
}

function makeColorTex(canvas: HTMLCanvasElement, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

function makeDataTex(canvas: HTMLCanvasElement, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(maxAniso, 4);
  return tex;
}

let cachedWeaveCanvas: HTMLCanvasElement | null = null;

function getWeaveTile(): HTMLCanvasElement {
  if (cachedWeaveCanvas) return cachedWeaveCanvas;
  const tile = document.createElement('canvas');
  tile.width = 32;
  tile.height = 32;
  const tctx = tile.getContext('2d')!;
  const step = 8;
  for (let y = 0; y < 32; y += step) {
    for (let x = 0; x < 32; x += step) {
      const diag = (((x >> 3) + (y >> 3)) & 1) === 0;
      tctx.fillStyle = diag ? '#2c323e' : '#080a0f';
      tctx.fillRect(x, y, step - 1, step - 1);
      if (diag) {
        tctx.fillStyle = 'rgba(255,255,255,0.09)';
        tctx.fillRect(x, y, 4, 3);
      }
    }
  }
  cachedWeaveCanvas = tile;
  return tile;
}

function drawCarbonWeave(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.28): void {
  const pattern = ctx.createPattern(getWeaveTile(), 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawPanelSeamsAndFasteners(ctx: CanvasRenderingContext2D, w: number, h: number, seamLines: number[]): void {
  ctx.save();
  for (const fx of seamLines) {
    const x = w * fx;
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x - w * 0.025, h);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, 0);
    ctx.lineTo(x - w * 0.025 + 2, h);
    ctx.stroke();

    // Subtle dzus fastener dots along panel split
    ctx.fillStyle = 'rgba(226,232,240,0.45)';
    for (let t = 0.14; t <= 0.86; t += 0.24) {
      ctx.beginPath();
      ctx.arc(x - w * 0.025 * t + 8, h * t, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSurfaceShading(ctx: CanvasRenderingContext2D, w: number, h: number, finish: PaintFinish | undefined): void {
  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  if (finish === 'matte') {
    sheen.addColorStop(0.0, 'rgba(255,255,255,0.08)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.0)');
    sheen.addColorStop(1.0, 'rgba(0,0,0,0.36)');
  } else {
    sheen.addColorStop(0.0, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(0.22, 'rgba(255,255,255,0.05)');
    sheen.addColorStop(0.58, 'rgba(0,0,0,0.0)');
    sheen.addColorStop(1.0, 'rgba(0,0,0,0.32)');
  }
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
}

function lerpCurve(pts: Array<[number, number]>, t: number): number {
  if (t <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (t >= last[0]) return last[1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, v0] = pts[i];
    const [t1, v1] = pts[i + 1];
    if (t >= t0 && t <= t1) {
      return v0 + ((t - t0) / Math.max(0.0001, t1 - t0)) * (v1 - v0);
    }
  }
  return last[1];
}

// Physical surface arc lengths (meters) matching carModel.ts LoftStations so every logo stays 1:1 undistorted
const SIDEPOD_ARC_CURVE: Array<[number, number]> = [
  [0, 0.501],
  [0.134, 0.595],
  [0.344, 0.586],
  [0.58, 0.483],
  [0.804, 0.334],
  [1, 0.196],
];
const ENGINE_COVER_ARC_CURVE: Array<[number, number]> = [
  [0, 0.513],
  [0.153, 0.555],
  [0.447, 0.491],
  [0.741, 0.359],
  [1, 0.212],
];
const NOSE_TOP_ARC_CURVE: Array<[number, number]> = [
  [0, 0.103],
  [0.061, 0.266],
  [0.217, 0.377],
  [0.417, 0.492],
  [0.609, 0.653],
  [0.783, 0.792],
  [1, 0.82],
];

const sidepodScaleX = (rxFromFront: number) => lerpCurve(SIDEPOD_ARC_CURVE, rxFromFront) / 1.12;
const engineCoverScaleX = (rxFromFront: number) => lerpCurve(ENGINE_COVER_ARC_CURVE, rxFromFront) / 0.85;
const noseScaleY = (ryFromTip: number) => lerpCurve(NOSE_TOP_ARC_CURVE, ryFromTip) / 1.15;
const RW_FLAP_SCALE_X = 4.0 / (1.0 / 0.175); // 0.70 exact match for 1024x256 on 1.0x0.175m flap

function drawUnstretched(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  fn: () => void
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sx, sy);
  fn();
  ctx.restore();
}

function isKickSauberTeam(team: TeamLivery): boolean {
  return (
    team.id === 'volt' &&
    (team.logoVariant === 'kick-sauber' || team.chassisCode === 'C45' || team.chassisCode === 'C44')
  );
}

/** Crisp blocky Kick-inspired K racing emblem matching the TeamLogo shield. */
function drawKickMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  const s = size / 24;
  ctx.save();
  ctx.translate(cx - size * 0.5, cy - size * 0.5);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(2 * s, 2 * s);
  ctx.lineTo(9 * s, 2 * s);
  ctx.lineTo(9 * s, 10 * s);
  ctx.lineTo(13 * s, 10 * s);
  ctx.lineTo(13 * s, 6 * s);
  ctx.lineTo(17 * s, 6 * s);
  ctx.lineTo(17 * s, 2 * s);
  ctx.lineTo(22 * s, 2 * s);
  ctx.lineTo(22 * s, 8 * s);
  ctx.lineTo(18 * s, 8 * s);
  ctx.lineTo(18 * s, 10 * s);
  ctx.lineTo(16 * s, 12 * s);
  ctx.lineTo(18 * s, 14 * s);
  ctx.lineTo(18 * s, 16 * s);
  ctx.lineTo(22 * s, 16 * s);
  ctx.lineTo(22 * s, 22 * s);
  ctx.lineTo(17 * s, 22 * s);
  ctx.lineTo(17 * s, 18 * s);
  ctx.lineTo(13 * s, 18 * s);
  ctx.lineTo(13 * s, 14 * s);
  ctx.lineTo(9 * s, 14 * s);
  ctx.lineTo(9 * s, 22 * s);
  ctx.lineTo(2 * s, 22 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawKickWordmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  fontSize: number,
  greenHex: string,
  align: CanvasTextAlign = 'center'
): void {
  ctx.save();
  ctx.font = `900 ${fontSize}px "Chakra Petch", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = greenHex;
  ctx.fillText('KICK', x, y - fontSize * 0.14);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(fontSize * 0.36)}px "Chakra Petch", sans-serif`;
  ctx.fillText('STAKE · SAUBER', x, y + fontSize * 0.44);
  ctx.restore();
}

function drawFourRings(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  lineWidth: number
): void {
  const step = radius * 1.44;
  ctx.save();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 4; i++) {
    const rx = cx + (i - 1.5) * step;
    ctx.beginPath();
    ctx.arc(rx, cy + 1.5, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  for (let i = 0; i < 4; i++) {
    const rx = cx + (i - 1.5) * step;
    ctx.beginPath();
    ctx.arc(rx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawChargingBullSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);
  ctx.fillStyle = color;
  ctx.beginPath();
  // Sleeker sculpted forward-charging bull silhouette with curved tail & lowered horns
  ctx.moveTo(-54, -4);
  ctx.quadraticCurveTo(-48, -22, -32, -16);
  ctx.quadraticCurveTo(-24, -6, -14, -4);
  ctx.quadraticCurveTo(4, -18, 22, -14);
  ctx.quadraticCurveTo(34, -22, 46, -30);
  ctx.lineTo(39, -12);
  ctx.lineTo(54, -6);
  ctx.quadraticCurveTo(46, 4, 32, 6);
  ctx.lineTo(44, 24);
  ctx.lineTo(28, 24);
  ctx.lineTo(20, 10);
  ctx.quadraticCurveTo(4, 16, -10, 12);
  ctx.lineTo(-22, 28);
  ctx.lineTo(-38, 28);
  ctx.lineTo(-26, 8);
  ctx.quadraticCurveTo(-42, 12, -48, 22);
  ctx.quadraticCurveTo(-40, 2, -54, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMicrosoftLogo(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, textColor = '#ffffff'): void {
  ctx.save();
  ctx.translate(cx, cy);
  const sq = size * 0.42;
  const gap = size * 0.08;
  const startX = -size * 2.55;
  const topY = -sq - gap * 0.5;
  ctx.fillStyle = '#f25022';
  ctx.fillRect(startX, topY, sq, sq);
  ctx.fillStyle = '#7fba00';
  ctx.fillRect(startX + sq + gap, topY, sq, sq);
  ctx.fillStyle = '#00a4ef';
  ctx.fillRect(startX, topY + sq + gap, sq, sq);
  ctx.fillStyle = '#ffb900';
  ctx.fillRect(startX + sq + gap, topY + sq + gap, sq, sq);
  ctx.fillStyle = textColor;
  ctx.font = `700 ${Math.round(size)}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Microsoft', startX + sq * 2 + gap * 2.5, size * 0.04);
  ctx.restore();
}

function drawPetronasDroplet(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, s * 0.14);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.58);
  ctx.bezierCurveTo(s * 0.48, -s * 0.08, s * 0.46, s * 0.5, 0, s * 0.54);
  ctx.bezierCurveTo(-s * 0.46, s * 0.5, -s * 0.48, -s * 0.08, 0, -s * 0.58);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, s * 0.12, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHpRoundel(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.save();
  // Subtle crisp outer rim
  ctx.fillStyle = '#0096d6';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(2.5, radius * 0.06);
  ctx.stroke();

  // Authentic geometric tilted 'hp' bars inside the circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.96, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.transform(1, 0, -0.22, 1, 0, 0);
  ctx.fillStyle = '#ffffff';
  const s = radius / 100;
  // h: tall left stem extending up to top edge, arch, right leg
  ctx.fillRect(-52 * s, -105 * s, 21 * s, 148 * s);
  ctx.fillRect(-52 * s, -34 * s, 58 * s, 19 * s);
  ctx.fillRect(-15 * s, -34 * s, 21 * s, 77 * s);
  // p: left stem extending down to bottom edge, loop
  ctx.fillRect(18 * s, -34 * s, 21 * s, 140 * s);
  ctx.fillRect(18 * s, -34 * s, 52 * s, 19 * s);
  ctx.fillRect(50 * s, -34 * s, 20 * s, 77 * s);
  ctx.fillRect(18 * s, 24 * s, 52 * s, 19 * s);
  // Inner counter cutout of 'p' loop
  ctx.fillStyle = '#0096d6';
  ctx.fillRect(39 * s, -15 * s, 13 * s, 39 * s);
  ctx.restore();
  ctx.restore();
}

function drawThreePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  withRing = true
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (withRing) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3, r * 0.1);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.stroke();
  }
  const sr = withRing ? r * 0.88 : r;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
    const ox = Math.cos(a) * sr;
    const oy = Math.sin(a) * sr;
    const la = a - 0.52;
    const ra = a + 0.52;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(la) * (sr * 0.17), Math.sin(la) * (sr * 0.17));
    ctx.lineTo(ox, oy);
    ctx.lineTo(Math.cos(ra) * (sr * 0.17), Math.sin(ra) * (sr * 0.17));
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFordOval(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#0a3a8c';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.5, ry * 0.13);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = Math.max(1.5, ry * 0.06);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.9, ry * 0.84, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 800 ${Math.round(ry * 1.15)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Ford', 0, ry * 0.06);
  ctx.restore();
}

function drawAramcoLockup(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(size)}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('aramco', -size * 2.55, 0);
  // Stylized teal-to-blue radial star burst mark beside wordmark
  const bx = size * 1.9;
  const grad = ctx.createLinearGradient(bx - size * 0.45, -size * 0.45, bx + size * 0.45, size * 0.45);
  grad.addColorStop(0, '#00c48c');
  grad.addColorStop(1, '#0284c7');
  ctx.strokeStyle = grad;
  ctx.lineWidth = Math.max(2.5, size * 0.1);
  ctx.beginPath();
  ctx.arc(bx, 0, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(bx + Math.cos(a) * size * 0.16, Math.sin(a) * size * 0.16);
    ctx.lineTo(bx + Math.cos(a) * size * 0.44, Math.sin(a) * size * 0.44);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOkxMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string): void {
  // Iconic geometric 3x3 checker-block OKX emblem beside crisp wordmark
  ctx.save();
  ctx.translate(cx, cy);
  const b = size * 0.25;
  ctx.fillStyle = color;
  const cells = [
    [-1.5, -1.5],
    [0.5, -1.5],
    [-0.5, -0.5],
    [-1.5, 0.5],
    [0.5, 0.5],
  ];
  for (const [gx, gy] of cells) {
    ctx.fillRect(gx * b - size * 1.32, gy * b, b * 0.9, b * 0.9);
  }
  ctx.font = `800 ${Math.round(size)}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('OKX', -size * 0.72, size * 0.04);
  ctx.restore();
}

function drawTgrMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.transform(1, 0, -0.18, 1, 0, 0);
  // Iconic GR red/black motorsport split block
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-size * 1.55, -size * 0.58, size * 1.05, size * 1.16);
  ctx.fillStyle = '#e11d2a';
  ctx.fillRect(-size * 0.5, -size * 0.58, size * 2.05, size * 1.16);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(size * 0.92)}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('T', -size * 1.02, size * 0.04);
  ctx.fillText('GR', size * 0.52, size * 0.04);
  ctx.restore();
}

function drawScudettoShield(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(2, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(-s * 0.44, -s * 0.52);
  ctx.lineTo(s * 0.44, -s * 0.52);
  ctx.lineTo(s * 0.44, s * 0.02);
  ctx.quadraticCurveTo(s * 0.42, s * 0.44, 0, s * 0.62);
  ctx.quadraticCurveTo(-s * 0.42, s * 0.44, -s * 0.44, s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Tricolore crown
  ctx.fillStyle = '#009246';
  ctx.fillRect(-s * 0.4, -s * 0.49, s * 0.266, s * 0.14);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-s * 0.134, -s * 0.49, s * 0.268, s * 0.14);
  ctx.fillStyle = '#ce2b37';
  ctx.fillRect(s * 0.134, -s * 0.49, s * 0.266, s * 0.14);
  // Stylized prancing silhouette mark
  ctx.fillStyle = '#111318';
  ctx.beginPath();
  ctx.moveTo(-s * 0.14, s * 0.34);
  ctx.lineTo(-s * 0.04, s * 0.08);
  ctx.lineTo(-s * 0.22, -s * 0.06);
  ctx.lineTo(-s * 0.02, -s * 0.12);
  ctx.lineTo(s * 0.08, -s * 0.28);
  ctx.lineTo(s * 0.22, -s * 0.16);
  ctx.lineTo(s * 0.1, 0);
  ctx.lineTo(s * 0.22, s * 0.24);
  ctx.lineTo(s * 0.08, s * 0.14);
  ctx.lineTo(0, s * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCadillacCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-s * 0.85, -s * 0.28, s * 1.7, s * 0.56);
  ctx.strokeRect(-s * 0.85, -s * 0.28, s * 1.7, s * 0.56);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-s * 0.82, -s * 0.25, s * 0.4, s * 0.24);
  ctx.fillRect(0, 0, s * 0.42, s * 0.25);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-s * 0.42, 0, s * 0.42, s * 0.25);
  ctx.fillRect(s * 0.42, -s * 0.25, s * 0.4, s * 0.24);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-s * 0.42, -s * 0.25, s * 0.42, s * 0.24);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, -s * 0.25, s * 0.42, s * 0.24);
  ctx.restore();
}

function drawAlpineMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, s * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.62, s * 0.42);
  ctx.lineTo(0, -s * 0.46);
  ctx.lineTo(s * 0.36, s * 0.42);
  ctx.moveTo(-s * 0.66, s * 0.12);
  ctx.lineTo(s * 0.66, s * 0.12);
  ctx.stroke();
  ctx.restore();
}

function drawValkyrieMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, -s * 0.34);
  ctx.lineTo(-s * 0.32, -s * 0.34);
  ctx.lineTo(0, s * 0.28);
  ctx.lineTo(s * 0.32, -s * 0.34);
  ctx.lineTo(s * 0.72, -s * 0.34);
  ctx.lineTo(0, s * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Iconic ragged three-claw Monster Energy scratch mark painted directly onto clearcoat bodywork. */
function drawMonsterClawMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color = '#65f52b',
  shadowColor = 'rgba(2, 16, 12, 0.55)'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const k = size / 100;
  ctx.scale(k, k);

  const claws = [
    [
      [-34, -46], [-23, -44], [-18, -28], [-22, -16], [-18, 8], [-22, 34], [-15, 48],
      [-26, 38], [-31, 16], [-28, -8], [-34, -24], [-38, -38],
    ],
    [
      [-7, -50], [6, -46], [9, -30], [4, -12], [8, 14], [4, 38], [9, 52],
      [-2, 42], [-6, 18], [-2, -6], [-8, -28], [-11, -40],
    ],
    [
      [21, -44], [33, -40], [36, -24], [30, -8], [34, 12], [29, 32], [33, 44],
      [23, 34], [19, 14], [22, -6], [17, -26], [16, -38],
    ],
  ];

  const trace = () => {
    for (const pts of claws) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Recessed shadow beneath clearcoat for painted-in depth
  ctx.save();
  ctx.translate(2.5, 3);
  ctx.fillStyle = shadowColor;
  trace();
  ctx.restore();

  const grad = ctx.createLinearGradient(0, -50, 0, 50);
  grad.addColorStop(0, '#c2ff7d');
  grad.addColorStop(0.42, color);
  grad.addColorStop(1, '#18b848');
  ctx.fillStyle = grad;
  trace();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.4;
  for (const pts of claws) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] + 2, pts[0][1] + 4);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.lineTo(pts[4][0], pts[4][1]);
    ctx.stroke();
  }
  ctx.restore();
}

/** Condensed angular MONSTER lockup with subtle contour tint so it sits natively on metallic paint. */
function drawMonsterLockup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hPx: number,
  showClaw = true,
  align: CanvasTextAlign = 'center'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const textX = showClaw && align === 'left' ? hPx * 0.92 : showClaw && align === 'right' ? -hPx * 0.92 : 0;
  if (showClaw) {
    const clawX = align === 'left' ? hPx * 0.38 : align === 'right' ? -hPx * 0.38 : -hPx * 2.05;
    drawMonsterClawMark(ctx, clawX, -hPx * 0.04, hPx * 0.96);
  }
  const fontSize = Math.round(hPx * 0.72);
  ctx.font = `italic 800 ${fontSize}px "Chakra Petch", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, hPx * 0.08);
  ctx.strokeStyle = 'rgba(4, 24, 28, 0.72)';
  ctx.strokeText('MONSTER', textX, -hPx * 0.06);
  const ink = ctx.createLinearGradient(0, -fontSize * 0.6, 0, fontSize * 0.5);
  ink.addColorStop(0, '#f8fafc');
  ink.addColorStop(0.7, '#d9f99d');
  ink.addColorStop(1, '#4ade80');
  ctx.fillStyle = ink;
  ctx.fillText('MONSTER', textX, -hPx * 0.06);

  ctx.font = `700 ${Math.max(10, Math.round(hPx * 0.24))}px "Chakra Petch", sans-serif`;
  ctx.fillStyle = 'rgba(134, 239, 172, 0.92)';
  ctx.fillText('ENERGY', textX + (align === 'left' ? 4 : align === 'right' ? -4 : 0), hPx * 0.37);
  ctx.restore();
}

/** Integrated RB racing emblem (twin charging sun-ring + bold italic RB mark, no sticker box). */
function drawRbRacingBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  align: CanvasTextAlign = 'center'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const offsetX = align === 'left' ? size * 0.55 : align === 'right' ? -size * 0.55 : 0;
  ctx.translate(offsetX, 0);

  // Subtle golden sun disc sitting under the charging emblem
  const sunR = size * 0.38;
  const sunGrad = ctx.createRadialGradient(0, -size * 0.04, 2, 0, 0, sunR);
  sunGrad.addColorStop(0, '#fde047');
  sunGrad.addColorStop(0.75, '#f59e0b');
  sunGrad.addColorStop(1, 'rgba(245, 158, 11, 0.85)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(0, 0, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle dark contour ring so the disc feels embedded into metallic clearcoat
  ctx.strokeStyle = 'rgba(5, 22, 42, 0.65)';
  ctx.lineWidth = Math.max(2, size * 0.045);
  ctx.stroke();

  // Crisp twin red speed-slashed bull silhouette + bold italic RB lettering
  drawChargingBullSilhouette(ctx, -size * 0.19, -size * 0.25, size / 115, size / 115, '#dc2626');
  ctx.save();
  ctx.scale(-1, 1);
  drawChargingBullSilhouette(ctx, -size * 0.19, -size * 0.25, size / 115, size / 115, '#dc2626');
  ctx.restore();

  const fSize = Math.round(size * 0.54);
  ctx.font = `italic 900 ${fSize}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.08);
  ctx.strokeStyle = 'rgba(6, 22, 54, 0.88)';
  ctx.strokeText('RB', 0, size * 0.04);
  ctx.fillStyle = '#e11d48';
  ctx.fillText('RB', 0, size * 0.04);
  ctx.restore();
}

/** Crisp forged-wheel BBS emblem rendered directly over paint with subtle silver metallic bevel. */
function drawBbsLogo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  goldAccent = true
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const fSize = Math.round(size * 0.62);
  ctx.font = `italic 900 ${fSize}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  // Angled forged rim bracket frame (transparent interior — bodywork shows straight through)
  const bw = size * 1.18;
  const bh = size * 0.48;
  ctx.beginPath();
  ctx.moveTo(-bw * 0.46, -bh * 0.5);
  ctx.lineTo(bw * 0.54, -bh * 0.5);
  ctx.lineTo(bw * 0.46, bh * 0.5);
  ctx.lineTo(-bw * 0.54, bh * 0.5);
  ctx.closePath();
  ctx.fillStyle = 'rgba(4, 18, 36, 0.34)';
  ctx.fill();
  ctx.strokeStyle = goldAccent ? 'rgba(250, 204, 21, 0.9)' : 'rgba(226, 232, 240, 0.88)';
  ctx.lineWidth = Math.max(2, size * 0.055);
  ctx.stroke();

  ctx.lineWidth = Math.max(2, size * 0.06);
  ctx.strokeStyle = 'rgba(4, 18, 36, 0.72)';
  ctx.strokeText('BBS', 0, size * 0.02);
  const silver = ctx.createLinearGradient(0, -bh * 0.5, 0, bh * 0.5);
  silver.addColorStop(0, '#ffffff');
  silver.addColorStop(0.55, '#e2e8f0');
  silver.addColorStop(1, '#94a3b8');
  ctx.fillStyle = silver;
  ctx.fillText('BBS', 0, size * 0.02);
  ctx.restore();
}

/** Authentic PIRELLI wordmark with the iconic extended top horizontal P-bar painted directly onto bodywork. */
function drawPirelliLogo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  align: CanvasTextAlign = 'center'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const fSize = Math.round(size * 0.48);
  const barW = size * 2.15;
  const barX = align === 'left' ? 0 : align === 'right' ? -barW : -barW * 0.5;
  const textX = align === 'left' ? size * 0.06 : align === 'right' ? -size * 0.06 : 0;

  // Classic Pirelli extended top crimson roof bar + crisp yellow undercut rule
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(barX, -size * 0.34, barW, size * 0.12);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(barX, -size * 0.22, barW, size * 0.05);

  ctx.font = `italic 900 ${fSize}px "Chakra Petch", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, size * 0.07);
  ctx.strokeStyle = 'rgba(4, 18, 36, 0.78)';
  ctx.strokeText('PIRELLI', textX, size * 0.06);
  ctx.fillStyle = '#facc15';
  ctx.fillText('PIRELLI', textX, size * 0.06);
  ctx.restore();
}

/**
 * Subtle metallic clearcoat integration overlay drawn *over* painted decals so panel reflections,
 * subtle flake grain, and curved surface falloff unify the decals into the bodywork paint.
 */
function drawClearcoatIntegrationPass(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  // Soft studio clearcoat reflection sweep across both paint AND decals (keeps greens/blues rich!)
  const sweep = ctx.createLinearGradient(0, 0, w * 0.3, h);
  sweep.addColorStop(0, 'rgba(255,255,255,0.08)');
  sweep.addColorStop(0.28, 'rgba(220,255,248,0.03)');
  sweep.addColorStop(0.62, 'rgba(2,18,36,0.04)');
  sweep.addColorStop(1, 'rgba(2,12,26,0.22)');
  ctx.fillStyle = sweep;
  ctx.fillRect(0, 0, w, h);

  // Fine metallic pearl micro-grain unifying decal edges with metallic base coat
  ctx.globalAlpha = 0.038;
  ctx.fillStyle = '#e0f2fe';
  for (let i = 0; i < 360; i++) {
    const gx = (i * 197 + (i % 7) * 29) % w;
    const gy = (i * 131 + (i % 11) * 19) % h;
    ctx.fillRect(gx, gy, 2, 2);
  }
  ctx.restore();
}

/** Subtle 2026 RB22 woven diagonal jacquard pattern layered into high-gloss heritage blue paint. */
function drawRbJacquardPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alpha = 0.24
): void {
  ctx.save();
  const step = 36;
  ctx.strokeStyle = `rgba(96, 165, 250, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 1.6;
  for (let y = -step; y < h + step; y += step) {
    for (let x = -step; x < w + step; x += step) {
      const alt = ((Math.floor(x / step) + Math.floor(y / step)) & 1) === 0;
      ctx.beginPath();
      if (alt) {
        ctx.moveTo(x + 6, y + step - 8);
        ctx.lineTo(x + step * 0.5, y + 6);
        ctx.lineTo(x + step - 6, y + step - 8);
      } else {
        ctx.moveTo(x + 8, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + 10);
        ctx.lineTo(x + step - 8, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + step - 10);
        ctx.closePath();
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Iconic Red Bull Racing sunburst disc + crisp white-outlined forward-charging bull silhouette. */
function drawRedBullSunLogo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  mode: 'single-right' | 'single-left' | 'twin' = 'single-right'
): void {
  ctx.save();
  ctx.translate(cx, cy);

  const sunR = size * 0.34;
  const sunGrad = ctx.createRadialGradient(-sunR * 0.14, -sunR * 0.16, 2, 0, 0, sunR);
  sunGrad.addColorStop(0, '#ffe44d');
  sunGrad.addColorStop(0.68, '#ffb800');
  sunGrad.addColorStop(1, '#ea8c00');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(0, 0, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(2, size * 0.018);
  ctx.stroke();

  const drawOutlinedBull = (ox: number, oy: number, sX: number, sY: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(sX, sY);
    ctx.beginPath();
    ctx.moveTo(-54, -4);
    ctx.quadraticCurveTo(-48, -22, -32, -16);
    ctx.quadraticCurveTo(-24, -6, -14, -4);
    ctx.quadraticCurveTo(4, -18, 22, -14);
    ctx.quadraticCurveTo(34, -22, 46, -30);
    ctx.lineTo(39, -12);
    ctx.lineTo(54, -6);
    ctx.quadraticCurveTo(46, 4, 32, 6);
    ctx.lineTo(44, 24);
    ctx.lineTo(28, 24);
    ctx.lineTo(20, 10);
    ctx.quadraticCurveTo(4, 16, -10, 12);
    ctx.lineTo(-22, 28);
    ctx.lineTo(-38, 28);
    ctx.lineTo(-26, 8);
    ctx.quadraticCurveTo(-42, 12, -48, 22);
    ctx.quadraticCurveTo(-40, 2, -54, -4);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#d90f2b';
    ctx.fill();
    ctx.restore();
  };

  const bScale = size / 118;
  if (mode === 'twin') {
    drawOutlinedBull(-size * 0.34, size * 0.02, bScale * 0.72, bScale * 0.72);
    drawOutlinedBull(size * 0.34, size * 0.02, -bScale * 0.72, bScale * 0.72);
  } else {
    const dir = mode === 'single-left' ? -1 : 1;
    drawOutlinedBull(dir * size * 0.04, size * 0.02, dir * bScale * 1.18, bScale * 1.18);
  }
  ctx.restore();
}

/** Crisp wide-tracked geometric ORACLE wordmark matching the 2026 RB22 title sponsor lockup. */
function drawOracleWordmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  fontSize: number,
  color = '#f8fafc',
  align: CanvasTextAlign = 'center'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.font = `700 ${Math.round(fontSize)}px "Chakra Petch", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  // Slight subtle shadow beneath clearcoat for instant separation over jacquard blue
  ctx.fillStyle = 'rgba(4, 12, 36, 0.45)';
  ctx.fillText('ORACLE', 0, Math.max(2, fontSize * 0.04));
  ctx.fillStyle = color;
  ctx.fillText('ORACLE', 0, 0);
  ctx.restore();
}

/** Crisp Mobil 1 technical partner lockup (white "Mobil" with signature red "o" and "1"). */
function drawMobil1Logo(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  const f = Math.round(size);
  ctx.font = `800 ${f}px "Chakra Petch", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const totalW = f * 3.15;
  let x = -totalW * 0.5;
  const parts: Array<[string, string]> = [
    ['M', '#f8fafc'],
    ['o', '#ef1b2d'],
    ['bil ', '#f8fafc'],
    ['1', '#ef1b2d'],
  ];
  for (const [txt, col] of parts) {
    ctx.fillStyle = 'rgba(4, 12, 36, 0.45)';
    ctx.fillText(txt, x, 2);
    ctx.fillStyle = col;
    ctx.fillText(txt, x, 0);
    x += ctx.measureText(txt).width;
  }
  ctx.restore();
}

function drawPillBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: string,
  fg: string,
  text: string,
  fontPx: number
): void {
  ctx.save();
  const r = Math.min(h * 0.2, 10);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.font = `italic 800 ${fontPx}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w * 0.5, y + h * 0.53);
  ctx.restore();
}

function drawSidepodMaps(
  team: TeamLivery,
  side: 'right' | 'left',
  maxAniso: number
): { color: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 256;
  const rctx = rc.getContext('2d')!;

  const baseR = finishBaseRoughness(team.paintFinish, team.roughness);
  const carbonR = 0.48;
  rctx.fillStyle = grayByte(baseR);
  rctx.fillRect(0, 0, rc.width, rc.height);

  const primary = team.primary;
  const secondary = team.secondary;
  const accent = team.accent;
  const rw = rc.width;
  const rh = rc.height;

  const paintCarbonPoly = (draw: (context: CanvasRenderingContext2D, cw: number, ch: number) => void) => {
    ctx.save();
    draw(ctx, w, h);
    ctx.fillStyle = '#0e1117';
    ctx.fill();
    ctx.clip();
    drawCarbonWeave(ctx, w, h, 0.42);
    ctx.restore();

    rctx.save();
    draw(rctx, rw, rh);
    rctx.fillStyle = grayByte(carbonR);
    rctx.fill();
    rctx.restore();
  };

  ctx.save();
  rctx.save();
  if (side === 'left') {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    rctx.translate(rw, 0);
    rctx.scale(-1, 1);
  }

  // Base coat
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, w, h);
  if (team.paintFinish === 'matte') {
    drawCarbonWeave(ctx, w, h, 0.14);
  }

  // Shared ground-effect raw carbon undercut strip along lower sill
  paintCarbonPoly((g, cw, ch) => {
    g.beginPath();
    g.moveTo(0, ch * 0.85);
    g.quadraticCurveTo(cw * 0.48, ch * 0.89, cw, ch * 0.68);
    g.lineTo(cw, ch);
    g.lineTo(0, ch);
    g.closePath();
  });

  switch (team.id) {
    case 'rosso': {
      // Ferrari SF-26: Rosso Corsa + sweeping white elliptical band + blue HP + yellow Modena ribbon + tricolore
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.34, 0);
      ctx.lineTo(w * 0.78, 0);
      ctx.quadraticCurveTo(w * 0.68, h * 0.56, w * 0.84, h);
      ctx.lineTo(w * 0.44, h);
      ctx.quadraticCurveTo(w * 0.25, h * 0.52, w * 0.34, 0);
      ctx.closePath();
      ctx.fill();

      // Rear exposed gloss-black carbon tail
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(cw * 0.79, 0);
        g.lineTo(cw, 0);
        g.lineTo(cw, ch);
        g.lineTo(cw * 0.84, ch);
        g.quadraticCurveTo(cw * 0.68, ch * 0.55, cw * 0.79, 0);
        g.closePath();
      });

      // Flowing Modena yellow upper spear
      ctx.strokeStyle = accent;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.14);
      ctx.bezierCurveTo(w * 0.34, h * 0.1, w * 0.54, h * 0.26, w, h * 0.18);
      ctx.stroke();

      // Crisp Italian tricolore stripe along lower sill
      ctx.fillStyle = '#009246';
      ctx.fillRect(w * 0.06, h * 0.77, 40, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.06 + 40, h * 0.77, 40, 18);
      ctx.fillStyle = '#ce2b37';
      ctx.fillRect(w * 0.06 + 80, h * 0.77, 40, 18);

      // Subtle yellow Modena badge outline near front shoulder
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.1, h * 0.28);
      ctx.lineTo(w * 0.14, h * 0.28);
      ctx.lineTo(w * 0.138, h * 0.36);
      ctx.lineTo(w * 0.12, h * 0.39);
      ctx.lineTo(w * 0.102, h * 0.36);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'papaya': {
      // McLaren MCL40: Diagonal Papaya & anthracite carbon weave blocking + sky speed blades
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(0, ch * 0.64);
        g.lineTo(cw * 0.34, ch * 0.42);
        g.lineTo(cw * 0.5, ch * 0.72);
        g.lineTo(cw * 0.72, 0);
        g.lineTo(cw, 0);
        g.lineTo(cw, ch);
        g.lineTo(0, ch);
        g.closePath();
      });

      // Keep top shoulder papaya crisp
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(w * 0.72, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w * 0.94, h * 0.22);
      ctx.lineTo(w * 0.65, h * 0.28);
      ctx.closePath();
      ctx.fill();

      // Diagonal speed blade in accent sky blue
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.42, h * 0.76);
      ctx.lineTo(w * 0.68, 0);
      ctx.lineTo(w * 0.73, 0);
      ctx.lineTo(w * 0.48, h * 0.78);
      ctx.closePath();
      ctx.fill();

      // White leading shoulder slash
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(w * 0.04, h * 0.12);
      ctx.lineTo(w * 0.42, h * 0.12);
      ctx.lineTo(w * 0.36, h * 0.2);
      ctx.lineTo(0, h * 0.2);
      ctx.closePath();
      ctx.fill();

      // Papaya rear wedge
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(w * 0.74, h * 0.46);
      ctx.lineTo(w * 0.98, h * 0.24);
      ctx.lineTo(w * 0.94, h * 0.38);
      ctx.lineTo(w * 0.7, h * 0.58);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'bull': {
      // Red Bull RB22 (2026): High-gloss heritage royal-navy blue shifting to obsidian carbon,
      // woven jacquard micro-pattern, Ford Racing blue & crimson/gold lower contour ribbon
      const rbGrad = ctx.createLinearGradient(0, 0, w, h * 0.92);
      rbGrad.addColorStop(0.0, '#0f349c');
      rbGrad.addColorStop(0.45, '#091f63');
      rbGrad.addColorStop(0.8, '#06133d');
      rbGrad.addColorStop(1.0, '#040a20');
      ctx.fillStyle = rbGrad;
      ctx.fillRect(0, 0, w, h);

      // Signature 2026 jacquard pattern subtly integrated into the gloss paint
      drawRbJacquardPattern(ctx, w, h, 0.2);

      // Exposed gloss-black carbon waist taper at rear & lower skirt
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(cw * 0.72, ch * 0.92);
        g.lineTo(cw * 0.94, ch * 0.36);
        g.lineTo(cw, ch * 0.28);
        g.lineTo(cw, ch);
        g.lineTo(0, ch);
        g.lineTo(0, ch * 0.84);
        g.closePath();
      });

      // Flowing Ford Racing electric blue aerodynamic lower wave
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.bezierCurveTo(w * 0.38, h * 0.78, w * 0.68, h * 0.68, w * 0.96, h * 0.38);
      ctx.lineTo(w * 0.99, h * 0.48);
      ctx.bezierCurveTo(w * 0.7, h * 0.79, w * 0.38, h * 0.88, 0, h * 0.86);
      ctx.closePath();
      ctx.fill();

      // Razor-sharp white + crimson + sun-yellow heritage accent lines following the undercut
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.bezierCurveTo(w * 0.38, h * 0.78, w * 0.68, h * 0.68, w * 0.96, h * 0.38);
      ctx.stroke();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.835);
      ctx.bezierCurveTo(w * 0.38, h * 0.835, w * 0.68, h * 0.735, w * 0.98, h * 0.435);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.14);
      ctx.bezierCurveTo(w * 0.36, h * 0.12, w * 0.68, h * 0.16, w * 0.98, h * 0.08);
      ctx.stroke();
      break;
    }

    case 'silver': {
      // Mercedes W17 (photo-matched): Liquid silver nose -> deep obsidian carbon waist/rear,
      // iconic bold curved white/silver speed bars sliced by jet-black dividers, vivid Petronas
      // teal waist ribbon, bright white PETRONAS on black lower pod, and dense silver starfield.
      ctx.fillStyle = '#090b0f';
      ctx.fillRect(0, 0, w, h);

      // Exposed carbon weave sweeping behind the speed bars to the rear deck
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(cw * 0.44, ch);
        g.lineTo(cw * 0.56, 0);
        g.lineTo(cw, 0);
        g.lineTo(cw, ch);
        g.closePath();
      });

      // Liquid brushed silver front flank curving down cleanly into the black lower waist
      const silGrad = ctx.createLinearGradient(0, 0, w * 0.54, h * 0.25);
      silGrad.addColorStop(0, '#e5ecf2');
      silGrad.addColorStop(0.62, '#b9c5d1');
      silGrad.addColorStop(1, '#7a8896');
      ctx.fillStyle = silGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.56, 0);
      ctx.bezierCurveTo(w * 0.48, h * 0.26, w * 0.34, h * 0.46, w * 0.14, h * 0.54);
      ctx.lineTo(0, h * 0.56);
      ctx.closePath();
      ctx.fill();

      // Solid obsidian upper shoulder bevel band carrying crisp white TeamViewer branding
      ctx.fillStyle = '#080a0e';
      ctx.beginPath();
      ctx.moveTo(w * 0.18, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h * 0.22);
      ctx.lineTo(w * 0.14, h * 0.16);
      ctx.closePath();
      ctx.fill();

      // Hero W17 signature: curved obsidian cutout with 5 bold white/silver vertical speed bars
      // sliced by deep jet-black dividers right above the Petronas teal ribbon!
      ctx.fillStyle = '#080a0e';
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.14);
      ctx.lineTo(w * 0.62, h * 0.16);
      ctx.bezierCurveTo(w * 0.6, h * 0.34, w * 0.55, h * 0.46, w * 0.5, h * 0.52);
      ctx.lineTo(w * 0.16, h * 0.53);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 5; i++) {
        const bx = w * (0.255 + i * 0.068);
        const topY = h * (0.16 + i * 0.008);
        const botY = h * (0.5 - i * 0.01);
        const bw = w * (0.048 - i * 0.003);
        const shear = w * 0.026;
        const barGrad = ctx.createLinearGradient(bx, topY, bx, botY);
        barGrad.addColorStop(0, i === 0 ? 'rgba(203,213,225,0.85)' : 'rgba(248,250,252,0.96)');
        barGrad.addColorStop(1, i === 0 ? 'rgba(148,163,184,0.8)' : 'rgba(226,232,240,0.94)');
        ctx.fillStyle = barGrad;
        ctx.beginPath();
        ctx.moveTo(bx, topY);
        ctx.lineTo(bx + bw, topY);
        ctx.quadraticCurveTo(bx + bw - shear * 0.45, (topY + botY) * 0.5, bx + bw - shear, botY);
        ctx.lineTo(bx - shear, botY);
        ctx.quadraticCurveTo(bx - shear * 0.45, (topY + botY) * 0.5, bx, topY);
        ctx.closePath();
        ctx.fill();
      }

      // Vivid Petronas turquoise ribbon sweeping sharply under the silver bars across the waist
      ctx.strokeStyle = '#00e2cf';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.53);
      ctx.bezierCurveTo(w * 0.24, h * 0.53, w * 0.5, h * 0.47, w, h * 0.29);
      ctx.stroke();

      ctx.strokeStyle = '#a5fff5';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.505);
      ctx.bezierCurveTo(w * 0.24, h * 0.505, w * 0.5, h * 0.445, w, h * 0.265);
      ctx.stroke();

      // Secondary lower Petronas teal pinstripe along the obsidian floor skirt
      ctx.strokeStyle = 'rgba(0,226,207,0.8)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.93);
      ctx.lineTo(w * 0.6, h * 0.89);
      ctx.lineTo(w, h * 0.72);
      ctx.stroke();

      // Dense iconic diamond Mercedes three-pointed starfield on obsidian rear flank
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 7; col++) {
          const sx = 0.59 + col * 0.056 + (row % 2) * 0.028;
          const sy = 0.34 + row * 0.15;
          if (sx > 0.97 || sy > 0.89) continue;
          const fade = Math.max(0.24, 0.92 - col * 0.095 - row * 0.05);
          const sr = 20 - col * 0.9;
          drawUnstretched(ctx, w * sx, h * sy, sidepodScaleX(sx), 1, () => {
            drawThreePointStar(ctx, 0, 0, sr, `rgba(241,245,249,${fade.toFixed(2)})`, false);
          });
        }
      }
      break;
    }

    case 'emerald': {
      // Aston Martin AMR26: Deep metallic British Racing Green + lime/chartreuse pinstripes + Aramco blue tail
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(cw * 0.44, ch);
        g.lineTo(cw * 0.76, ch * 0.26);
        g.lineTo(cw, ch * 0.2);
        g.lineTo(cw, ch);
        g.closePath();
      });

      // Signature chartreuse/lime edge pinstripes
      ctx.fillStyle = accent;
      ctx.fillRect(0, h * 0.12, w * 0.88, 16);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.72);
      ctx.lineTo(w * 0.56, h * 0.72);
      ctx.lineTo(w * 0.86, h * 0.12);
      ctx.lineTo(w * 0.93, h * 0.12);
      ctx.lineTo(w * 0.62, h * 0.8);
      ctx.lineTo(0, h * 0.8);
      ctx.closePath();
      ctx.fill();

      // Aramco blue rear wing/flank trailing sweep
      ctx.fillStyle = team.rearWingAccent ?? '#0284c7';
      ctx.beginPath();
      ctx.moveTo(w * 0.64, h * 0.84);
      ctx.lineTo(w * 0.98, h * 0.16);
      ctx.lineTo(w, h * 0.3);
      ctx.lineTo(w * 0.72, h * 0.88);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'alpine': {
      // Alpine A526: Metallic electric blue + bold BWT pink sidepod + exposed carbon lower flank
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.18, h * 0.16);
      ctx.lineTo(w * 0.66, 0);
      ctx.lineTo(w * 0.56, h * 0.88);
      ctx.lineTo(w * 0.08, h * 0.88);
      ctx.closePath();
      ctx.fill();

      // Crisp white dividing pinstripe
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(w * 0.64, 0);
      ctx.lineTo(w * 0.67, 0);
      ctx.lineTo(w * 0.57, h * 0.88);
      ctx.lineTo(w * 0.54, h * 0.88);
      ctx.closePath();
      ctx.fill();

      // Exposed carbon lower sill flare
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(0, ch * 0.72);
        g.lineTo(cw * 0.58, ch * 0.78);
        g.lineTo(cw, ch * 0.54);
        g.lineTo(cw, ch);
        g.lineTo(0, ch);
        g.closePath();
      });

      // Iconic triple BWT pink aero slashes across rear electric blue panel
      ctx.fillStyle = accent;
      for (let i = 0; i < 3; i++) {
        const bx = w * (0.69 + i * 0.085);
        ctx.beginPath();
        ctx.moveTo(bx + 24, h * 0.16);
        ctx.lineTo(bx + 54, h * 0.16);
        ctx.lineTo(bx + 20, h * 0.62);
        ctx.lineTo(bx - 10, h * 0.62);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'heritage': {
      // Williams FW48: Vibrant gloss cobalt/navy + flowing sky-blue aero stripes + Duracell copper shoulder
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.64, h * 0.72);
      ctx.lineTo(w, h * 0.24);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.5, h);
      ctx.closePath();
      ctx.fill();

      const bands: Array<[number, number, string]> = [
        [0.12, 0.23, accent],
        [0.25, 0.3, '#f8fafc'],
        [0.64, 0.71, accent],
      ];
      for (const [y0, y1, col] of bands) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, h * y0);
        ctx.lineTo(w * 0.74, h * y0);
        ctx.lineTo(w * 0.96, h * (y0 - 0.09));
        ctx.lineTo(w * 0.96, h * (y1 - 0.09));
        ctx.lineTo(w * 0.74, h * y1);
        ctx.lineTo(0, h * y1);
        ctx.closePath();
        ctx.fill();
      }

      // Metallic copper Duracell upper shoulder accent echoing the battery airbox
      const cop = ctx.createLinearGradient(w * 0.62, 0, w * 0.9, 0);
      cop.addColorStop(0, '#8f5219');
      cop.addColorStop(0.5, '#e09a4b');
      cop.addColorStop(1, '#7c4312');
      ctx.fillStyle = cop;
      ctx.fillRect(w * 0.62, h * 0.02, w * 0.28, 22);
      break;
    }

    case 'carbon': {
      // Haas VF-26: Crisp white base + flowing crimson TGR sweep + black lower bodywork
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(cw * 0.42, ch * 0.92);
        g.quadraticCurveTo(cw * 0.64, ch * 0.44, cw * 0.92, ch * 0.16);
        g.lineTo(cw, ch * 0.16);
        g.lineTo(cw, ch);
        g.lineTo(cw * 0.24, ch);
        g.closePath();
      });

      // Flowing crimson red TGR racing slash
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.34, h * 0.9);
      ctx.quadraticCurveTo(w * 0.58, h * 0.42, w * 0.88, h * 0.08);
      ctx.lineTo(w * 0.96, h * 0.08);
      ctx.quadraticCurveTo(w * 0.66, h * 0.48, w * 0.44, h * 0.92);
      ctx.closePath();
      ctx.fill();

      // Forward crimson nose-to-sidepod pinstripe
      ctx.fillStyle = accent;
      ctx.fillRect(0, h * 0.16, w * 0.46, 16);
      break;
    }

    case 'cobalt': {
      // Racing Bulls VCARB 03: Uninterrupted crisp white upper + glossy cobalt/royal blue lower + red trim
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.58);
      ctx.quadraticCurveTo(w * 0.46, h * 0.48, w, h * 0.28);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Crisp red divider ribbon
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.55);
      ctx.quadraticCurveTo(w * 0.46, h * 0.45, w, h * 0.25);
      ctx.lineTo(w, h * 0.3);
      ctx.quadraticCurveTo(w * 0.46, h * 0.5, 0, h * 0.6);
      ctx.closePath();
      ctx.fill();

      // Glossy Ford Racing royal blue rear diagonal collar
      ctx.fillStyle = '#07225e';
      ctx.beginPath();
      ctx.moveTo(w * 0.72, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w * 0.88, h * 0.28);
      ctx.lineTo(w * 0.62, h * 0.28);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'volt': {
      if (isKickSauberTeam(team)) {
        // Kick Sauber C45/C44: Satin obsidian carbon base with vibrant neon-green diagonal speed bands
        paintCarbonPoly((g, cw, ch) => {
          g.beginPath();
          g.rect(0, 0, cw, ch);
        });
        const neon = accent || '#39ff14';
        // Dramatic sweeping green shoulder wedge
        const grad = ctx.createLinearGradient(0, 0, w * 0.92, h);
        grad.addColorStop(0, neon);
        grad.addColorStop(0.55, '#19c800');
        grad.addColorStop(1, 'rgba(12,16,21,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.02);
        ctx.lineTo(w * 0.72, 0);
        ctx.lineTo(w * 0.42, h * 0.38);
        ctx.lineTo(0, h * 0.24);
        ctx.closePath();
        ctx.fill();

        // Bold electric green lower slash slicing across sidepod skirt
        ctx.fillStyle = neon;
        ctx.beginPath();
        ctx.moveTo(w * 0.06, h);
        ctx.lineTo(w * 0.38, h * 0.56);
        ctx.lineTo(w * 0.48, h * 0.56);
        ctx.lineTo(w * 0.18, h);
        ctx.closePath();
        ctx.fill();

        // Thin bright neon pinstripe trailing edge
        ctx.fillStyle = neon;
        ctx.beginPath();
        ctx.moveTo(w * 0.62, h);
        ctx.lineTo(w * 0.9, 0);
        ctx.lineTo(w * 0.94, 0);
        ctx.lineTo(w * 0.67, h);
        ctx.closePath();
        ctx.fill();
        break;
      }

      // Audi R26: Matte Titanium Silver front + exposed black carbon rear + sharp Lava Red diagonal slashes
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(cw * 0.48, 0);
        g.lineTo(cw, 0);
        g.lineTo(cw, ch);
        g.lineTo(cw * 0.22, ch);
        g.closePath();
      });

      // Signature vivid Lava Red diagonal wedge slashing sidepod
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, 0);
      ctx.lineTo(w * 0.51, 0);
      ctx.lineTo(w * 0.25, h);
      ctx.lineTo(w * 0.1, h);
      ctx.closePath();
      ctx.fill();

      // Secondary trailing Lava Red aero slash
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.73, 0);
      ctx.lineTo(w * 0.81, 0);
      ctx.lineTo(w * 0.55, h);
      ctx.lineTo(w * 0.47, h);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'cadillac': {
      // Cadillac MAC-26: Asymmetric half-and-half crisp black & white split + subtle repeating chevron crest
      const baseCol = side === 'right' ? primary : secondary;
      const oppCol = side === 'right' ? secondary : primary;
      const chevCol = side === 'right' ? 'rgba(16,19,24,0.14)' : 'rgba(244,246,250,0.14)';

      ctx.fillStyle = baseCol;
      ctx.fillRect(0, 0, w, h);

      // Bold angled diagonal rear block
      ctx.fillStyle = oppCol;
      ctx.beginPath();
      ctx.moveTo(w * 0.56, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.32, h);
      ctx.closePath();
      ctx.fill();

      // Repeating Cadillac crest V-chevron pattern
      ctx.fillStyle = chevCol;
      for (let i = 0; i < 6; i++) {
        const cx = w * (0.04 + i * 0.088);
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

      // Chrome dividing rail
      ctx.fillStyle = '#d8e0e8';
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
      // Valkyrie GP: Deep, saturated emerald racing green shifting seamlessly into electric teal & sapphire blue
      const gbGrad = ctx.createLinearGradient(0, 0, w, h * 0.88);
      gbGrad.addColorStop(0.0, '#008742');
      gbGrad.addColorStop(0.36, '#00964f');
      gbGrad.addColorStop(0.58, '#007d78');
      gbGrad.addColorStop(0.78, '#0754a8');
      gbGrad.addColorStop(1.0, '#06205c');
      ctx.fillStyle = gbGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle sculpted shoulder sheen (clean, no busy stripes obscuring decals)
      const topHighlight = ctx.createLinearGradient(0, 0, w * 0.8, h * 0.5);
      topHighlight.addColorStop(0.0, 'rgba(34, 211, 108, 0.24)');
      topHighlight.addColorStop(0.52, 'rgba(0, 175, 110, 0.08)');
      topHighlight.addColorStop(1.0, 'rgba(14, 116, 224, 0.0)');
      ctx.fillStyle = topHighlight;
      ctx.fillRect(0, 0, w, h * 0.58);

      // Single sleek lime-to-cyan contour pinstripe tracing the green-to-blue shift boundary
      const ribbonGrad = ctx.createLinearGradient(w * 0.44, 0, w * 0.84, h);
      ribbonGrad.addColorStop(0, '#4ade80');
      ribbonGrad.addColorStop(0.55, '#00e6a8');
      ribbonGrad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = ribbonGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.59, 0);
      ctx.lineTo(w * 0.608, 0);
      ctx.lineTo(w * 0.37, h);
      ctx.lineTo(w * 0.352, h);
      ctx.closePath();
      ctx.fill();

      // Exposed satin-carbon lower floor undercut edge matching real F1 aero floors
      paintCarbonPoly((g, cw, ch) => {
        g.beginPath();
        g.moveTo(0, ch * 0.85);
        g.lineTo(cw * 0.52, ch * 0.82);
        g.lineTo(cw, ch * 0.74);
        g.lineTo(cw, ch);
        g.lineTo(0, ch);
        g.closePath();
      });

      // Lower emerald-to-cyan ground-effect trim line along the carbon undercut lip
      const skirtGrad = ctx.createLinearGradient(0, 0, w, 0);
      skirtGrad.addColorStop(0, '#00e676');
      skirtGrad.addColorStop(0.6, '#00d4b8');
      skirtGrad.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = skirtGrad;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.845);
      ctx.lineTo(w * 0.52, h * 0.815);
      ctx.lineTo(w, h * 0.735);
      ctx.lineTo(w, h * 0.76);
      ctx.lineTo(w * 0.52, h * 0.84);
      ctx.lineTo(0, h * 0.87);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  // Subtle top accent pinstripe
  ctx.fillStyle = accent;
  ctx.globalAlpha = team.id === 'cadillac' ? 0.5 : 0.88;
  ctx.fillRect(0, 0, w, 10);
  ctx.globalAlpha = 1;

  drawPanelSeamsAndFasteners(ctx, w, h, [0.3, 0.72]);
  drawSurfaceShading(ctx, w, h, team.paintFinish);
  ctx.restore();
  rctx.restore();

  // Upright, un-mirrored, physically proportioned emblems & team wordmarks (zero horizontal stretch!)
  const isRight = side === 'right';
  const anchorRx = 0.08;
  const drawMirroredX = (rxFromFront: number) => (isRight ? w * rxFromFront : w * (1 - rxFromFront));
  const align: CanvasTextAlign = isRight ? 'left' : 'right';

  switch (team.id) {
    case 'rosso': {
      const rx = 0.56;
      drawUnstretched(ctx, drawMirroredX(rx), h * 0.45, sidepodScaleX(rx), 1, () => {
        drawHpRoundel(ctx, 0, 0, 82);
      });
      break;
    }
    case 'papaya': {
      const rx = 0.25;
      drawUnstretched(ctx, drawMirroredX(rx), h * 0.4, sidepodScaleX(rx), 1, () => {
        drawOkxMark(ctx, 0, 0, 68, '#0f172a');
      });
      break;
    }
    case 'bull': {
      // Dominant crisp white ORACLE title wordmark cleanly centered on the jacquard blue flank
      const rxOracle = 0.41;
      drawUnstretched(ctx, drawMirroredX(rxOracle), h * 0.46, sidepodScaleX(rxOracle), 1, () => {
        drawOracleWordmark(ctx, 0, 0, 122, '#f8fafc', 'center');
      });
      // Clean Ford oval on the blue forward lower panel
      const rxFord = 0.2;
      drawUnstretched(ctx, drawMirroredX(rxFord), h * 0.72, sidepodScaleX(rxFord), 1, () => {
        drawFordOval(ctx, 0, 0, 74, 34);
      });
      // Mobil 1 technical partner on the upper forward shoulder
      const rxMob = 0.23;
      drawUnstretched(ctx, drawMirroredX(rxMob), h * 0.25, sidepodScaleX(rxMob), 1, () => {
        drawMobil1Logo(ctx, 0, 0, 44);
      });
      // ROKT secondary wordmark on the lower mid-rear blue skirt
      const rxRokt = 0.56;
      drawUnstretched(ctx, drawMirroredX(rxRokt), h * 0.71, sidepodScaleX(rxRokt), 1, () => {
        ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
        ctx.font = '800 38px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ROKT', 0, 0);
      });
      // Gate.io partner on upper rear shoulder ahead of rear tire
      const rxGate = 0.71;
      drawUnstretched(ctx, drawMirroredX(rxGate), h * 0.28, sidepodScaleX(rxGate), 1, () => {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
        ctx.font = '700 36px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Gate.io', 0, 0);
      });
      drawPanelSeamsAndFasteners(ctx, w, h, [0.3, 0.72]);
      drawClearcoatIntegrationPass(ctx, w, h);
      break;
    }
    case 'emerald': {
      const rx = 0.34;
      drawUnstretched(ctx, drawMirroredX(rx), h * 0.42, sidepodScaleX(rx), 1, () => {
        drawAramcoLockup(ctx, 0, 0, 58);
      });
      break;
    }
    case 'alpine': {
      const rx = 0.34;
      drawUnstretched(ctx, drawMirroredX(rx), h * 0.44, sidepodScaleX(rx), 1, () => {
        drawPillBadge(ctx, -92, -38, 184, 76, '#ffffff', '#e11d74', 'BWT', 52);
      });
      break;
    }
    case 'heritage': {
      const rx = 0.14;
      drawUnstretched(ctx, drawMirroredX(rx), h * 0.44, sidepodScaleX(0.3), 1, () => {
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'italic 800 68px "Chakra Petch", sans-serif';
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText('WILLIAMS', 0, 0);
      });
      break;
    }
    case 'carbon': {
      const rxTgr = 0.25;
      drawUnstretched(ctx, drawMirroredX(rxTgr), h * 0.39, sidepodScaleX(rxTgr), 1, () => {
        drawTgrMark(ctx, 0, 0, 58);
      });
      const rxMg = 0.48;
      drawUnstretched(ctx, drawMirroredX(rxMg), h * 0.71, sidepodScaleX(rxMg), 1, () => {
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 32px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MONEYGRAM', 0, 0);
      });
      break;
    }
    case 'cobalt': {
      const rxBull = 0.62;
      drawUnstretched(ctx, drawMirroredX(rxBull), h * 0.6, sidepodScaleX(rxBull) * (isRight ? 1 : -1), 1, () => {
        drawChargingBullSilhouette(ctx, 0, 0, 1.85, 1.85, '#e2e8f0');
      });
      const rxVisa = 0.2;
      drawUnstretched(ctx, drawMirroredX(rxVisa), h * 0.32, sidepodScaleX(rxVisa), 1, () => {
        ctx.fillStyle = secondary;
        ctx.font = 'italic 800 64px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VISA', 0, 0);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-74, -28, 22, 10);
      });
      const rxCash = 0.4;
      drawUnstretched(ctx, drawMirroredX(rxCash), h * 0.32, sidepodScaleX(rxCash), 1, () => {
        drawPillBadge(ctx, -98, -28, 196, 56, '#16a34a', '#ffffff', '$ CASH APP', 30);
      });
      break;
    }
    case 'volt': {
      if (isKickSauberTeam(team)) {
        const neon = accent || '#39ff14';
        const rxMark = 0.72;
        drawUnstretched(ctx, drawMirroredX(rxMark), h * 0.38, sidepodScaleX(rxMark), 1, () => {
          drawKickMark(ctx, 0, 0, 122, neon);
        });
        drawUnstretched(ctx, drawMirroredX(anchorRx), h * 0.44, sidepodScaleX(0.24), 1, () => {
          drawKickWordmark(ctx, 0, 0, 82, neon, align);
        });
        break;
      }
      const rxRings = 0.74;
      drawUnstretched(ctx, drawMirroredX(rxRings), h * 0.35, sidepodScaleX(rxRings), 1, () => {
        drawFourRings(ctx, 0, 0, 42, accent, 12);
      });
      drawUnstretched(ctx, drawMirroredX(anchorRx), h * 0.44, sidepodScaleX(0.24), 1, () => {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'italic 800 84px "Chakra Petch", sans-serif';
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText('AUDI', 0, 0);
      });
      break;
    }
    case 'cadillac': {
      const ink = isRight ? '#0f172a' : '#f8fafc';
      drawUnstretched(ctx, drawMirroredX(anchorRx), h * 0.44, sidepodScaleX(0.28), 1, () => {
        ctx.fillStyle = ink;
        ctx.font = 'italic 800 66px "Chakra Petch", sans-serif';
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText('CADILLAC', 0, 0);
      });
      break;
    }
    case 'silver': {
      // Crisp bright white PETRONAS on deep obsidian lower sidepod + white TeamViewer on black shoulder + AMG front cheek
      const rxPet = 0.36;
      drawUnstretched(ctx, drawMirroredX(rxPet), h * 0.7, sidepodScaleX(rxPet), 1, () => {
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 62px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PETRONAS', 0, 0);
      });
      const rxTv = 0.35;
      drawUnstretched(ctx, drawMirroredX(rxTv), h * 0.09, sidepodScaleX(rxTv), 1, () => {
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(-108, -14, 24, 24);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-96, -2, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 32px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('TeamViewer', -76, 0);
      });
      drawUnstretched(ctx, drawMirroredX(0.068), h * 0.34, sidepodScaleX(0.22), 1, () => {
        ctx.fillStyle = '#090b0f';
        ctx.font = 'italic 800 50px "Chakra Petch", sans-serif';
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText('AMG', 0, 0);
      });
      break;
    }
    case 'valkyrie':
    default: {
      // Seamless painted-in sponsors scaled boldly to physical flank proportions (un-mirrored!)
      const rxRb = 0.14;
      drawUnstretched(ctx, drawMirroredX(rxRb), h * 0.34, sidepodScaleX(rxRb), 1, () => {
        drawRbRacingBadge(ctx, 0, 0, 122, 'center');
      });

      // Hero Monster Energy claw + wordmark flowing across the emerald-to-teal main flank
      const rxMon = 0.42;
      drawUnstretched(ctx, drawMirroredX(rxMon), h * 0.42, sidepodScaleX(rxMon), 1, () => {
        drawMonsterLockup(ctx, 0, 0, 118, true, 'center');
      });

      // Forged-wheel BBS emblem placed cleanly on the visible sapphire-blue panel forward of the rear tire
      const rxBbs = 0.68;
      drawUnstretched(ctx, drawMirroredX(rxBbs), h * 0.44, sidepodScaleX(rxBbs), 1, () => {
        drawBbsLogo(ctx, 0, 0, 108, true);
      });

      // Pirelli lockup grounded clearly along the lower emerald-to-teal skirt
      const rxPir = 0.3;
      drawUnstretched(ctx, drawMirroredX(rxPir), h * 0.74, sidepodScaleX(rxPir), 1, () => {
        drawPirelliLogo(ctx, 0, 0, 88, 'center');
      });

      // Re-apply subtle panel seams, fasteners & clearcoat reflection sweep *over* decals
      drawPanelSeamsAndFasteners(ctx, w, h, [0.3, 0.72]);
      drawClearcoatIntegrationPass(ctx, w, h);
      break;
    }
  }

  // Chassis code + racing number tag positioned cleanly inside the broad front flank
  const tagInk =
    team.id === 'cadillac'
      ? isRight
        ? '#0f172a'
        : '#f8fafc'
      : team.id === 'volt'
        ? isKickSauberTeam(team)
          ? '#f8fafc'
          : '#1e293b'
        : team.id === 'silver'
          ? '#1e293b'
          : contrastInk(primary);
  drawUnstretched(ctx, drawMirroredX(anchorRx), h * 0.66, sidepodScaleX(0.18), 1, () => {
    ctx.fillStyle = tagInk;
    ctx.globalAlpha = 0.88;
    ctx.font = '700 32px "Chakra Petch", sans-serif';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(`${team.chassisCode ?? team.code} · #${team.number}`, 0, 0);
  });

  return {
    color: makeColorTex(c, maxAniso),
    rough: makeDataTex(rc, maxAniso),
  };
}

function drawEngineCoverTexture(team: TeamLivery, side: 'right' | 'left', maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const isRight = side === 'right';

  ctx.save();
  if (!isRight) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }

  ctx.fillStyle = team.id === 'cadillac' ? (isRight ? team.primary : team.secondary) : team.primary;
  ctx.fillRect(0, 0, w, h);

  switch (team.id) {
    case 'rosso':
      ctx.fillStyle = team.secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, 0);
      ctx.lineTo(w * 0.68, 0);
      ctx.quadraticCurveTo(w * 0.58, h * 0.5, w * 0.72, h);
      ctx.lineTo(w * 0.22, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#111318';
      ctx.fillRect(w * 0.72, 0, w * 0.28, h);
      ctx.fillStyle = team.accent;
      ctx.fillRect(0, h * 0.14, w, 14);
      break;
    case 'bull': {
      // High-gloss RB22 heritage blue -> deep midnight navy engine cover with subtle jacquard weave
      const ecGrad = ctx.createLinearGradient(0, 0, w, h * 0.85);
      ecGrad.addColorStop(0.0, '#1036a3');
      ecGrad.addColorStop(0.46, '#081b5c');
      ecGrad.addColorStop(0.84, '#051033');
      ecGrad.addColorStop(1.0, '#04081a');
      ctx.fillStyle = ecGrad;
      ctx.fillRect(0, 0, w, h);

      drawRbJacquardPattern(ctx, w, h, 0.22);

      // Sleek yellow airbox scoop flare with crisp white & crimson hairline contour
      ctx.fillStyle = team.accent;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.26, 0);
      ctx.quadraticCurveTo(w * 0.16, h * 0.28, 0, h * 0.34);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.26, 0);
      ctx.quadraticCurveTo(w * 0.16, h * 0.28, 0, h * 0.34);
      ctx.stroke();

      // Dynamic Ford Racing blue & crimson trailing tail slash behind the sunburst bull
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(w * 0.56, h);
      ctx.lineTo(w * 0.82, 0);
      ctx.lineTo(w * 0.9, 0);
      ctx.lineTo(w * 0.64, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = team.secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.62, h);
      ctx.lineTo(w * 0.88, 0);
      ctx.lineTo(w * 0.95, 0);
      ctx.lineTo(w * 0.69, h);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'silver':
      // Deep obsidian carbon W17 engine cover + high-density gleaming diamond silver starfield + Petronas lower ribbon
      ctx.fillStyle = '#080a0e';
      ctx.fillRect(0, 0, w, h);
      drawCarbonWeave(ctx, w, h, 0.28);
      ctx.strokeStyle = '#00e2cf';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.88);
      ctx.bezierCurveTo(w * 0.32, h * 0.84, w * 0.65, h * 0.68, w, h * 0.56);
      ctx.stroke();
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 8; col++) {
          const sx = 0.41 + col * 0.072 + (row % 2) * 0.036;
          const sy = 0.2 + row * 0.14;
          if (sx > 0.96 || sy > 0.82) continue;
          const fade = Math.max(0.28, 0.95 - col * 0.085 - row * 0.04);
          const sr = 28 - col * 1.1;
          drawUnstretched(ctx, w * sx, h * sy, engineCoverScaleX(sx), 1, () => {
            drawThreePointStar(ctx, 0, 0, sr, `rgba(241,245,249,${fade.toFixed(2)})`, false);
          });
        }
      }
      break;
    case 'volt':
      if (isKickSauberTeam(team)) {
        drawCarbonWeave(ctx, w, h, 0.34);
        const neon = team.accent || '#39ff14';
        ctx.fillStyle = neon;
        ctx.beginPath();
        ctx.moveTo(w * 0.08, 0);
        ctx.lineTo(w * 0.34, 0);
        ctx.lineTo(w * 0.14, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w * 0.56, 0);
        ctx.lineTo(w * 0.64, 0);
        ctx.lineTo(w * 0.42, h);
        ctx.lineTo(w * 0.34, h);
        ctx.closePath();
        ctx.fill();
        break;
      }
      ctx.fillStyle = team.secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.34, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.14, h);
      ctx.closePath();
      ctx.fill();
      drawCarbonWeave(ctx, w, h, 0.28);
      ctx.fillStyle = team.accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, 0);
      ctx.lineTo(w * 0.42, 0);
      ctx.lineTo(w * 0.22, h);
      ctx.lineTo(w * 0.04, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 'papaya':
      ctx.fillStyle = team.secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.42, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.18, h);
      ctx.closePath();
      ctx.fill();
      drawCarbonWeave(ctx, w, h, 0.25);
      ctx.fillStyle = team.accent;
      ctx.fillRect(0, h * 0.84, w, 14);
      break;
    case 'emerald':
      ctx.fillStyle = team.accent;
      ctx.fillRect(0, h * 0.08, w, 16);
      ctx.fillStyle = team.rearWingAccent ?? '#0284c7';
      ctx.beginPath();
      ctx.moveTo(w * 0.62, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.44, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 'alpine':
      ctx.fillStyle = team.accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.2, 0);
      ctx.lineTo(w * 0.56, 0);
      ctx.lineTo(w * 0.36, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 'heritage':
      ctx.fillStyle = '#c87d32';
      ctx.fillRect(0, 0, w * 0.36, h * 0.22);
      ctx.fillStyle = team.accent;
      ctx.fillRect(0, h * 0.62, w, 24);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, h * 0.7, w, 12);
      break;
    case 'carbon':
      ctx.fillStyle = team.secondary;
      ctx.beginPath();
      ctx.moveTo(w * 0.44, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.2, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = team.accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, 0);
      ctx.lineTo(w * 0.48, 0);
      ctx.lineTo(w * 0.24, h);
      ctx.lineTo(w * 0.12, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 'cobalt':
      ctx.fillStyle = team.secondary;
      ctx.fillRect(w * 0.35, 0, w * 0.65, h);
      ctx.fillStyle = team.accent;
      ctx.fillRect(w * 0.32, 0, 18, h);
      break;
    case 'cadillac': {
      const opp = isRight ? team.secondary : team.primary;
      ctx.fillStyle = opp;
      ctx.beginPath();
      ctx.moveTo(w * 0.48, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.28, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d8e0e8';
      ctx.fillRect(w * 0.47, 0, 10, h);
      break;
    }
    case 'valkyrie':
    default: {
      // Deep emerald shoulder smoothly transitioning through teal into sapphire-blue engine cover tail
      const engGrad = ctx.createLinearGradient(0, 0, w, h * 0.88);
      engGrad.addColorStop(0.0, '#008742');
      engGrad.addColorStop(0.42, '#00856f');
      engGrad.addColorStop(0.74, '#0754a8');
      engGrad.addColorStop(1.0, '#051f59');
      ctx.fillStyle = engGrad;
      ctx.fillRect(0, 0, w, h);

      // Sleek emerald-to-cyan contour rib
      ctx.fillStyle = '#00e676';
      ctx.beginPath();
      ctx.moveTo(w * 0.38, h);
      ctx.lineTo(w * 0.56, 0);
      ctx.lineTo(w * 0.585, 0);
      ctx.lineTo(w * 0.405, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(w * 0.64, h);
      ctx.lineTo(w * 0.82, 0);
      ctx.lineTo(w * 0.84, 0);
      ctx.lineTo(w * 0.66, h);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      drawCarbonWeave(ctx, w, h, 0.12);
      break;
    }
  }

  drawSurfaceShading(ctx, w, h, team.paintFinish);
  ctx.restore();

  // Upright, physically proportioned emblems on the tallest section of the engine cover flank
  if (team.id === 'rosso') {
    const rx = 0.4;
    drawUnstretched(ctx, isRight ? w * rx : w * (1 - rx), h * 0.48, engineCoverScaleX(rx), 1, () => {
      drawHpRoundel(ctx, 0, 0, 96);
    });
  } else if (team.id === 'volt') {
    const rx = 0.46;
    drawUnstretched(ctx, isRight ? w * rx : w * (1 - rx), h * 0.5, engineCoverScaleX(rx), 1, () => {
      if (isKickSauberTeam(team)) {
        drawKickMark(ctx, 0, -14, 134, team.accent || '#39ff14');
        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 38px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SAUBER', 0, 74);
      } else {
        drawFourRings(ctx, 0, 0, 44, team.accent, 13);
      }
    });
  } else if (team.id === 'silver') {
    // Authentic W17 Microsoft 4-color logo & SOLERA branding along the black engine cover shoulder
    const rxMs = 0.25;
    drawUnstretched(ctx, isRight ? w * rxMs : w * (1 - rxMs), h * 0.3, engineCoverScaleX(rxMs), 1, () => {
      drawMicrosoftLogo(ctx, 0, 0, 64, '#ffffff');
    });
    const rxSol = 0.32;
    drawUnstretched(ctx, isRight ? w * rxSol : w * (1 - rxSol), h * 0.53, engineCoverScaleX(rxSol), 1, () => {
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'italic 800 46px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SOLERA', 0, 0);
    });
  } else if (team.id === 'bull') {
    // Hero iconic upright white-outlined charging red bull + blazing yellow sunburst on the engine cover!
    const rxSun = 0.37;
    drawUnstretched(ctx, isRight ? w * rxSun : w * (1 - rxSun), h * 0.45, engineCoverScaleX(rxSun), 1, () => {
      drawRedBullSunLogo(ctx, 0, 0, 290, isRight ? 'single-right' : 'single-left');
    });
    const rxFordEc = 0.66;
    drawUnstretched(ctx, isRight ? w * rxFordEc : w * (1 - rxFordEc), h * 0.72, engineCoverScaleX(rxFordEc), 1, () => {
      drawFordOval(ctx, 0, 0, 74, 34);
    });
    drawClearcoatIntegrationPass(ctx, w, h);
  } else if (team.id === 'valkyrie') {
    // Bold RB sun-ring badge & Monster claw mark integrated right into the green-to-blue engine cover
    const rxRb = 0.28;
    drawUnstretched(ctx, isRight ? w * rxRb : w * (1 - rxRb), h * 0.44, engineCoverScaleX(rxRb), 1, () => {
      drawRbRacingBadge(ctx, 0, 0, 152, 'center');
    });
    const rxClaw = 0.5;
    drawUnstretched(ctx, isRight ? w * rxClaw : w * (1 - rxClaw), h * 0.46, engineCoverScaleX(rxClaw), 1, () => {
      drawMonsterClawMark(ctx, 0, 0, 148, '#70ff38');
    });
    drawClearcoatIntegrationPass(ctx, w, h);
  }

  return makeColorTex(c, maxAniso);
}

function drawNoseWrapMaps(
  team: TeamLivery,
  maxAniso: number
): { color: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  // u: 0 = left (-X), 1 = right (+X); v: 0 = rear/cockpit (canvas bottom), 1 = nose tip (canvas top)
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = 256;
  rc.height = 512;
  const rctx = rc.getContext('2d')!;
  const baseR = finishBaseRoughness(team.paintFinish, team.roughness);
  rctx.fillStyle = grayByte(baseR);
  rctx.fillRect(0, 0, rc.width, rc.height);

  ctx.fillStyle = team.primary;
  ctx.fillRect(0, 0, w, h);

  switch (team.id) {
    case 'rosso':
      // Classic Rosso Corsa nose with Modena yellow center pinstripe & white cockpit collar
      ctx.fillStyle = team.secondary;
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = team.accent;
      ctx.fillRect(w * 0.455, h * 0.08, w * 0.09, h * 0.7);
      // Small Italian tricolore bar at nose tip
      ctx.fillStyle = '#009246';
      ctx.fillRect(w * 0.34, h * 0.03, w * 0.106, 22);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.446, h * 0.03, w * 0.108, 22);
      ctx.fillStyle = '#ce2b37';
      ctx.fillRect(w * 0.554, h * 0.03, w * 0.106, 22);
      drawUnstretched(ctx, w * 0.5, h * 0.18, 1, noseScaleY(0.18), () => {
        drawScudettoShield(ctx, 0, 0, 118);
      });
      break;

    case 'bull': {
      // Glossy RB22 heritage blue nose with jacquard micro-pattern, obsidian cheeks,
      // crisp sun-yellow tip with white/crimson border, twin charging bull logo & Ford/Mobil 1 decals
      const ng = ctx.createLinearGradient(0, 0, 0, h);
      ng.addColorStop(0.0, '#0f349c');
      ng.addColorStop(0.52, '#091f63');
      ng.addColorStop(1.0, '#050f30');
      ctx.fillStyle = ng;
      ctx.fillRect(0, 0, w, h);
      drawRbJacquardPattern(ctx, w, h, 0.2);

      // Sleek obsidian-navy outer cheek shading for sculpted depth
      ctx.fillStyle = 'rgba(4, 10, 30, 0.78)';
      ctx.fillRect(0, 0, w * 0.14, h);
      ctx.fillRect(w * 0.86, 0, w * 0.14, h);

      // Parabolic saturated sun-yellow nose tip framed by crisp white & crimson contour
      ctx.fillStyle = team.accent;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w * 0.88, h * 0.12);
      ctx.quadraticCurveTo(w * 0.5, h * 0.24, w * 0.12, h * 0.12);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, h * 0.12);
      ctx.quadraticCurveTo(w * 0.5, h * 0.24, w * 0.88, h * 0.12);
      ctx.stroke();

      ctx.strokeStyle = team.secondary;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(w * 0.1, h * 0.135);
      ctx.quadraticCurveTo(w * 0.5, h * 0.26, w * 0.9, h * 0.135);
      ctx.stroke();

      // Subtle Ford Racing blue & crimson hairline side trim along monocoque edge
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(w * 0.14, h * 0.26, 8, h * 0.74);
      ctx.fillRect(w * 0.86 - 8, h * 0.26, 8, h * 0.74);

      // Twin opposing white-outlined charging bulls + yellow sunburst logo on the nosecone
      drawUnstretched(ctx, w * 0.5, h * 0.3, 1, noseScaleY(0.3), () => {
        drawRedBullSunLogo(ctx, 0, 0, 178, 'twin');
      });

      // Clean Ford oval & Mobil 1 decals aligned below the racing number (#1 sits ~0.40..0.48)
      drawUnstretched(ctx, w * 0.5, h * 0.58, 1, noseScaleY(0.58), () => {
        drawFordOval(ctx, 0, 0, 92, 42);
      });
      drawUnstretched(ctx, w * 0.5, h * 0.7, 1, noseScaleY(0.7), () => {
        drawMobil1Logo(ctx, 0, 0, 56);
      });
      drawUnstretched(ctx, w * 0.5, h * 0.81, 1, noseScaleY(0.81), () => {
        drawOracleWordmark(ctx, 0, 0, 54, 'rgba(248,250,252,0.92)', 'center');
      });

      drawClearcoatIntegrationPass(ctx, w, h);
      break;
    }

    case 'papaya':
      // McLaren MCL40 diagonal papaya nose + exposed anthracite flanks
      ctx.fillStyle = team.secondary;
      ctx.fillRect(0, 0, w * 0.18, h);
      ctx.fillRect(w * 0.82, 0, w * 0.18, h);
      drawCarbonWeave(ctx, w * 0.18, h, 0.35);
      rctx.fillStyle = grayByte(0.48);
      rctx.fillRect(0, 0, rc.width * 0.18, rc.height);
      rctx.fillRect(rc.width * 0.82, 0, rc.width * 0.18, rc.height);
      ctx.fillStyle = team.accent;
      ctx.fillRect(w * 0.18, h * 0.1, 14, h * 0.82);
      ctx.fillRect(w * 0.82 - 14, h * 0.1, 14, h * 0.82);
      break;

    case 'silver':
      // Mercedes W17 brushed silver nose transitioning cleanly to jet black + twin Petronas teal ribbons
      ctx.fillStyle = '#0c1015';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.68);
      ctx.lineTo(w, h * 0.68);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = team.accent;
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(w * 0.13, 0);
      ctx.lineTo(w * 0.13, h * 0.6);
      ctx.lineTo(0, h * 0.78);
      ctx.moveTo(w * 0.87, 0);
      ctx.lineTo(w * 0.87, h * 0.6);
      ctx.lineTo(w, h * 0.78);
      ctx.stroke();
      drawUnstretched(ctx, w * 0.5, h * 0.15, 1, noseScaleY(0.15), () => {
        drawThreePointStar(ctx, 0, 0, 88, '#0f172a', true);
      });
      drawUnstretched(ctx, w * 0.5, h * 0.28, 1, noseScaleY(0.28), () => {
        drawMicrosoftLogo(ctx, 0, 0, 38, '#0f172a');
      });
      break;

    case 'emerald':
      // Aston Martin AMR26 deep British Racing Green + chartreuse/lime nose outline pinstripes
      ctx.fillStyle = team.accent;
      ctx.fillRect(w * 0.12, 0, 16, h);
      ctx.fillRect(w * 0.88 - 16, 0, 16, h);
      ctx.fillRect(w * 0.36, h * 0.04, w * 0.28, 12);
      break;

    case 'alpine':
      // Alpine A526 metallic electric blue + BWT pink nose flare + carbon side cheeks
      ctx.fillStyle = team.accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.26, 0);
      ctx.lineTo(w * 0.74, 0);
      ctx.lineTo(w * 0.62, h * 0.36);
      ctx.lineTo(w * 0.38, h * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(w * 0.22, h * 0.36, w * 0.56, 12);
      drawUnstretched(ctx, w * 0.5, h * 0.2, 1, noseScaleY(0.2), () => {
        drawAlpineMark(ctx, 0, 0, 108, '#ffffff');
      });
      break;

    case 'heritage':
      // Williams FW48 glossy cobalt + sky-blue flowing chevron stripes
      ctx.strokeStyle = team.accent;
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, h);
      ctx.lineTo(w * 0.5, h * 0.14);
      ctx.lineTo(w * 0.88, h);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h);
      ctx.lineTo(w * 0.5, h * 0.3);
      ctx.lineTo(w * 0.76, h);
      ctx.stroke();
      break;

    case 'carbon':
      // Haas VF-26 white nose + bold crimson TGR nose arrow
      ctx.fillStyle = team.accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.04);
      ctx.lineTo(w * 0.84, h * 0.3);
      ctx.lineTo(w * 0.68, h * 0.3);
      ctx.lineTo(w * 0.5, h * 0.16);
      ctx.lineTo(w * 0.32, h * 0.3);
      ctx.lineTo(w * 0.16, h * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = team.secondary;
      ctx.fillRect(0, 0, w * 0.1, h);
      ctx.fillRect(w * 0.9, 0, w * 0.1, h);
      break;

    case 'cobalt':
      // Racing Bulls VCARB 03 crisp white chassis + royal blue nose tip + red pinstripe
      ctx.fillStyle = team.secondary;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h * 0.22);
      ctx.lineTo(0, h * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = team.accent;
      ctx.fillRect(0, h * 0.22, w, 18);
      break;

    case 'volt':
      if (isKickSauberTeam(team)) {
        // Kick Sauber C45/C44 stealth carbon nose cone with vivid fluro-green chevron flank blades + K mark
        const neon = team.accent || '#39ff14';
        drawCarbonWeave(ctx, w, h, 0.34);
        ctx.fillStyle = neon;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.04);
        ctx.lineTo(w * 0.28, h * 0.14);
        ctx.lineTo(w * 0.22, h * 0.72);
        ctx.lineTo(0, h * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w, h * 0.04);
        ctx.lineTo(w * 0.72, h * 0.14);
        ctx.lineTo(w * 0.78, h * 0.72);
        ctx.lineTo(w, h * 0.56);
        ctx.closePath();
        ctx.fill();
        // Bold center nose tip chevron
        ctx.fillStyle = neon;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.01);
        ctx.lineTo(w * 0.68, h * 0.1);
        ctx.lineTo(w * 0.5, h * 0.07);
        ctx.lineTo(w * 0.32, h * 0.1);
        ctx.closePath();
        ctx.fill();
        drawKickMark(ctx, w * 0.5, h * 0.32, 132, neon);
        break;
      }
      // Audi R26 matte titanium silver nose + Lava Red edge slashes + carbon cockpit frame
      ctx.fillStyle = team.secondary;
      ctx.fillRect(0, h * 0.76, w, h * 0.24);
      rctx.fillStyle = grayByte(0.48);
      rctx.fillRect(0, rc.height * 0.76, rc.width, rc.height * 0.24);
      ctx.fillStyle = team.accent;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.12);
      ctx.lineTo(w * 0.22, h * 0.04);
      ctx.lineTo(w * 0.2, h * 0.76);
      ctx.lineTo(0, h * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w, h * 0.12);
      ctx.lineTo(w * 0.78, h * 0.04);
      ctx.lineTo(w * 0.8, h * 0.76);
      ctx.lineTo(w, h * 0.76);
      ctx.closePath();
      ctx.fill();
      break;

    case 'cadillac':
      // Cadillac MAC-26 crisp lengthwise half-black / half-white split + chrome center seam + chevrons
      ctx.fillStyle = team.secondary;
      ctx.fillRect(0, 0, w * 0.5, h);
      ctx.fillStyle = team.primary;
      ctx.fillRect(w * 0.5, 0, w * 0.5, h);
      // Repeating subtle crest chevrons on both sides
      for (let i = 0; i < 8; i++) {
        const y = i * 124;
        ctx.strokeStyle = 'rgba(244,246,250,0.14)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(0, y + 70);
        ctx.lineTo(w * 0.5, y + 10);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(16,19,24,0.12)';
        ctx.beginPath();
        ctx.moveTo(w, y + 70);
        ctx.lineTo(w * 0.5, y + 10);
        ctx.stroke();
      }
      // Polished chrome spine divider
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(w * 0.486, 0, w * 0.028, h);
      rctx.fillStyle = grayByte(0.08);
      rctx.fillRect(rc.width * 0.486, 0, rc.width * 0.028, rc.height);
      drawUnstretched(ctx, w * 0.5, h * 0.19, 1, noseScaleY(0.19), () => {
        drawCadillacCrest(ctx, 0, 0, 96);
      });
      break;

    case 'valkyrie':
    default: {
      // Deep saturated emerald green shifting smoothly down the nosecone into sapphire blue at the tip
      const noseGrad = ctx.createLinearGradient(0, h, 0, 0);
      noseGrad.addColorStop(0.0, '#008742');
      noseGrad.addColorStop(0.45, '#00964f');
      noseGrad.addColorStop(0.74, '#0754a8');
      noseGrad.addColorStop(1.0, '#06205c');
      ctx.fillStyle = noseGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle glossy lime-to-cyan contour pinstripes converging toward the nose tip
      const stripeG = ctx.createLinearGradient(0, h, 0, 0);
      stripeG.addColorStop(0, '#4ade80');
      stripeG.addColorStop(0.65, '#00e6a8');
      stripeG.addColorStop(1, '#38bdf8');
      ctx.fillStyle = stripeG;
      ctx.beginPath();
      ctx.moveTo(w * 0.14, h * 0.96);
      ctx.lineTo(w * 0.19, h * 0.96);
      ctx.lineTo(w * 0.24, h * 0.06);
      ctx.lineTo(w * 0.19, h * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.86, h * 0.96);
      ctx.lineTo(w * 0.81, h * 0.96);
      ctx.lineTo(w * 0.76, h * 0.06);
      ctx.lineTo(w * 0.81, h * 0.06);
      ctx.closePath();
      ctx.fill();

      // Integrated nosecone sponsor stack beneath clearcoat
      drawUnstretched(ctx, w * 0.5, h * 0.13, 1, noseScaleY(0.13), () => {
        drawPirelliLogo(ctx, 0, 0, 88, 'center');
      });
      drawUnstretched(ctx, w * 0.5, h * 0.27, 1, noseScaleY(0.27), () => {
        drawBbsLogo(ctx, 0, 0, 86, true);
      });
      drawUnstretched(ctx, w * 0.5, h * 0.44, 1, noseScaleY(0.44), () => {
        drawMonsterClawMark(ctx, 0, 0, 112, '#70ff38');
      });
      drawUnstretched(ctx, w * 0.5, h * 0.62, 1, noseScaleY(0.62), () => {
        drawValkyrieMark(ctx, 0, 0, 96, '#e0f2fe');
      });
      drawUnstretched(ctx, w * 0.5, h * 0.78, 1, noseScaleY(0.78), () => {
        drawRbRacingBadge(ctx, 0, 0, 102, 'center');
      });

      // Unify paint and decals with subtle clearcoat highlight sweep & panel joint
      ctx.strokeStyle = 'rgba(2, 16, 28, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, h * 0.36);
      ctx.lineTo(w * 0.88, h * 0.36);
      ctx.stroke();
      drawClearcoatIntegrationPass(ctx, w, h);
      break;
    }
  }

  return {
    color: makeColorTex(c, maxAniso),
    rough: makeDataTex(rc, maxAniso),
  };
}

function drawRearWingFlapTexture(team: TeamLivery, maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const bg = team.rearWingAccent ?? (team.id === 'rosso' ? team.secondary : team.wing);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (team.id === 'cadillac') {
    ctx.fillStyle = team.secondary;
    ctx.fillRect(0, 0, w * 0.5, h);
    ctx.fillStyle = team.primary;
    ctx.fillRect(w * 0.5, 0, w * 0.5, h);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(w * 0.49, 0, w * 0.02, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 800 58px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CAD', w * 0.25, h * 0.52);
    ctx.fillStyle = '#0f172a';
    ctx.fillText('MAC', w * 0.75, h * 0.52);
    return makeColorTex(c, maxAniso);
  }

  // Subtle weave on dark wings
  if (contrastInk(bg) === '#f8fafc') {
    drawCarbonWeave(ctx, w, h, 0.22);
  }

  // Accent top/bottom framing rails
  ctx.fillStyle = team.accent;
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(0, h - 16, w, 16);

  if (team.id === 'papaya') {
    ctx.fillStyle = team.primary;
    ctx.fillRect(0, 16, w, h - 32);
  } else if (team.id === 'alpine') {
    ctx.fillStyle = team.accent;
    ctx.fillRect(0, 16, w, h - 32);
  } else if (team.id === 'rosso') {
    ctx.fillStyle = team.primary;
    ctx.fillRect(0, 0, 140, h);
    ctx.fillRect(w - 140, 0, 140, h);
  }

  // All rear wing flap emblems & typography scaled to exact physical ratio (0.70) so circles stay round!
  drawUnstretched(ctx, w * 0.5, h * 0.5, RW_FLAP_SCALE_X, 1, () => {
    switch (team.id) {
      case 'volt':
        if (isKickSauberTeam(team)) {
          drawKickWordmark(ctx, 0, -4, 152, team.accent || '#39ff14', 'center');
        } else {
          // Iconic Audi red four rings on black carbon rear wing
          drawFourRings(ctx, 0, 0, 58, '#ef3120', 18);
        }
        break;
      case 'rosso':
        drawHpRoundel(ctx, 0, 2, 92);
        break;
      case 'emerald':
        drawAramcoLockup(ctx, 0, 2, 82);
        break;
      case 'papaya':
        drawOkxMark(ctx, 0, 2, 96, '#0f172a');
        break;
      case 'bull':
        // Authentic RB22 rear wing flap: bold crisp white ORACLE wordmark flanked by crimson/gold speed ticks
        ctx.fillStyle = '#d90f2b';
        ctx.fillRect(-460, -8, 66, 16);
        ctx.fillRect(394, -8, 66, 16);
        ctx.fillStyle = '#ffb800';
        ctx.fillRect(-460, 12, 44, 8);
        ctx.fillRect(416, 12, 44, 8);
        drawOracleWordmark(ctx, 0, 2, 134, '#f8fafc', 'center');
        break;
      case 'silver':
        // Authentic W17 rear wing flap: bold metallic CROWDSTRIKE wordmark on jet-black carbon (Photos 2 & 3)
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'italic 800 108px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CROWDSTRIKE', 0, 4);
        break;
      case 'alpine':
        ctx.fillStyle = '#ffffff';
        ctx.font = 'italic 800 132px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('BWT', 0, 6);
        break;
      case 'heritage':
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'italic 800 108px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('WILLIAMS', 0, 4);
        break;
      case 'carbon':
        drawTgrMark(ctx, 0, 2, 94);
        break;
      case 'cobalt':
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'italic 800 112px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VCARB', 0, 4);
        break;
      case 'valkyrie':
      default: {
        // Horizontal emerald-to-cobalt gradient flap painted with Monster + RB + Pirelli decals
        ctx.save();
        ctx.restore();
        break;
      }
    }
  });

  if (team.id === 'valkyrie') {
    const rwGrad = ctx.createLinearGradient(0, 0, w, 0);
    rwGrad.addColorStop(0, '#00a859');
    rwGrad.addColorStop(0.55, '#009382');
    rwGrad.addColorStop(1, '#0b3b8c');
    ctx.fillStyle = rwGrad;
    ctx.fillRect(0, 16, w, h - 32);
    ctx.fillStyle = '#00e676';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, h - 16, w, 16);

    drawUnstretched(ctx, w * 0.5, h * 0.5, RW_FLAP_SCALE_X, 1, () => {
      drawMonsterLockup(ctx, 0, 2, 128, true, 'center');
      drawRbRacingBadge(ctx, -430, 0, 118, 'center');
      drawBbsLogo(ctx, 430, 0, 96, true);
    });
    drawClearcoatIntegrationPass(ctx, w, h);
  }

  return makeColorTex(c, maxAniso);
}

function drawRearWingEndplateTexture(team: TeamLivery, side: 'right' | 'left', maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const isRight = side === 'right';

  ctx.save();
  if (!isRight) {
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
  }

  const bg = team.id === 'cadillac' ? (isRight ? team.primary : team.secondary) : team.wing;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  if (contrastInk(bg) === '#f8fafc') {
    drawCarbonWeave(ctx, size, size, 0.25);
  }

  // Bold team diagonal slash
  const slashColor =
    team.id === 'emerald'
      ? team.rearWingAccent ?? '#0284c7'
      : team.id === 'cadillac'
        ? '#cbd5e1'
        : team.accent;
  ctx.fillStyle = slashColor;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.14);
  ctx.lineTo(size, size * 0.04);
  ctx.lineTo(size, size * 0.22);
  ctx.lineTo(0, size * 0.34);
  ctx.closePath();
  ctx.fill();

  if (team.id === 'volt') {
    // Diagonal Lava Red Audi slash + bright red border
    ctx.fillStyle = team.accent;
    ctx.fillRect(0, 0, size, 28);
    ctx.fillRect(0, size - 36, size, 36);
  } else if (team.id === 'heritage') {
    // Copper Duracell crown tab
    ctx.fillStyle = '#c87d32';
    ctx.fillRect(size * 0.56, 0, size * 0.44, 54);
  } else if (team.id === 'rosso') {
    ctx.fillStyle = team.primary;
    ctx.fillRect(0, size * 0.38, size, size * 0.62);
    ctx.fillStyle = team.secondary;
    ctx.fillRect(0, size * 0.22, size, size * 0.16);
  }

  ctx.restore();

  // Upright crisp emblem or number on outer endplate
  if (team.id === 'volt') {
    if (isKickSauberTeam(team)) {
      drawKickMark(ctx, size * 0.5, size * 0.58, 128, team.accent || '#39ff14');
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 34px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STAKE', size * 0.5, size * 0.84);
    } else {
      drawFourRings(ctx, size * 0.5, size * 0.6, 38, team.accent, 11);
    }
  } else if (team.id === 'rosso') {
    drawHpRoundel(ctx, size * 0.5, size * 0.64, 72);
  } else if (team.id === 'silver') {
    // Authentic W17 obsidian carbon endplate: Snapdragon + CROWDSTRIKE + electric Petronas teal droplet emblem
    ctx.save();
    ctx.fillStyle = '#00e2cf';
    ctx.fillRect(0, size - 24, size, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 48px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Snapdragon', size * 0.5, size * 0.38);
    ctx.fillStyle = 'rgba(241,245,249,0.94)';
    ctx.font = 'italic 800 42px "Chakra Petch", sans-serif';
    ctx.fillText('CROWDSTRIKE', size * 0.5, size * 0.52);
    drawPetronasDroplet(ctx, size * 0.5, size * 0.76, 68, '#00e2cf');
    ctx.restore();
  } else if (team.id === 'bull') {
    // Sleek glossy RB22 navy-carbon endplate with jacquard weave, crimson/gold top slash,
    // white-outlined charging sunburst bull, italic #1 & Ford oval
    const epGrad = ctx.createLinearGradient(0, 0, size, size);
    epGrad.addColorStop(0, '#0d2c87');
    epGrad.addColorStop(0.6, '#07143b');
    epGrad.addColorStop(1, '#040a1f');
    ctx.fillStyle = epGrad;
    ctx.fillRect(0, 0, size, size);
    drawRbJacquardPattern(ctx, size, size, 0.22);

    ctx.fillStyle = team.secondary;
    ctx.fillRect(0, 0, size, 24);
    ctx.fillStyle = team.accent;
    ctx.fillRect(0, 24, size, 10);

    drawRedBullSunLogo(ctx, size * 0.5, size * 0.34, 154, isRight ? 'single-right' : 'single-left');

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 800 108px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(team.number), size * 0.5, size * 0.63);

    drawFordOval(ctx, size * 0.5, size * 0.84, 72, 30);
    drawClearcoatIntegrationPass(ctx, size, size);
  } else if (team.id === 'valkyrie') {
    // Emerald-to-sapphire gradient rear wing endplate with Monster claw, Pirelli, BBS & #9 integrated
    const epGrad = ctx.createLinearGradient(0, 0, size, size);
    epGrad.addColorStop(0, '#00b85c');
    epGrad.addColorStop(0.52, '#008c8a');
    epGrad.addColorStop(1, '#082766');
    ctx.fillStyle = epGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#00e676';
    ctx.fillRect(0, 0, size, 22);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, size - 24, size, 24);
    drawMonsterClawMark(ctx, size * 0.5, size * 0.34, 138, '#70ff38');
    drawPirelliLogo(ctx, size * 0.5, size * 0.64, 96, 'center');
    drawBbsLogo(ctx, size * 0.5, size * 0.84, 86, true);
    drawClearcoatIntegrationPass(ctx, size, size);
  } else {
    const ink = contrastInk(team.id === 'cadillac' ? (isRight ? team.primary : team.secondary) : bg);
    ctx.save();
    ctx.fillStyle = ink;
    ctx.font = 'italic 800 132px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(team.number), size * 0.5, size * 0.62);
    ctx.restore();
  }

  return makeColorTex(c, maxAniso);
}

function drawWheelCoverTexture(team: TeamLivery, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const style = team.wheelCoverStyle ?? 'dark';

  if (style === 'chrome') {
    const rad = ctx.createRadialGradient(cx - 24, cy - 24, 16, cx, cy, 126);
    rad.addColorStop(0, '#f8fafc');
    rad.addColorStop(0.5, '#cbd5e1');
    rad.addColorStop(0.85, '#94a3b8');
    rad.addColorStop(1, '#475569');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = team.primary;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillRect(-6, 36, 12, 48);
      ctx.restore();
    }
  } else if (style === 'chevron') {
    ctx.fillStyle = '#101318';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#f4f6fa';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, 0);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d8e0e8';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = style === 'aero' ? '#1c2432' : '#12151c';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#475569' : '#262d3a';
      ctx.fillRect(-9, 26, 18, 84);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-2, 32, 3, 72);
      ctx.restore();
    }
    ctx.strokeStyle = team.accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 110, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (team.id === 'valkyrie') {
    // Forged BBS aero wheel cover with emerald-to-blue radial trim ring
    const wg = ctx.createRadialGradient(cx, cy, 18, cx, cy, 126);
    wg.addColorStop(0, '#0f172a');
    wg.addColorStop(0.58, '#0b2e5e');
    wg.addColorStop(0.86, '#052b22');
    wg.addColorStop(1, '#081822');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#94a3b8' : '#334155';
      ctx.fillRect(-7, 28, 14, 82);
      ctx.restore();
    }
    const rimGrad = ctx.createLinearGradient(0, 0, size, size);
    rimGrad.addColorStop(0, '#00e676');
    rimGrad.addColorStop(1, '#0ea5e9');
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 110, 0, Math.PI * 2);
    ctx.stroke();
    drawBbsLogo(ctx, cx, cy - 66, 36, true);
    drawBbsLogo(ctx, cx, cy + 66, 36, true);
  } else if (team.id === 'bull') {
    // Sleek satin carbon RB22 aero wheel cover with anodized navy center & crimson/gold rim ring
    const wg = ctx.createRadialGradient(cx, cy, 16, cx, cy, 126);
    wg.addColorStop(0, '#0b1636');
    wg.addColorStop(0.55, '#111827');
    wg.addColorStop(1, '#05080f');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#334155' : '#1e293b';
      ctx.fillRect(-7, 28, 14, 80);
      ctx.restore();
    }
    ctx.strokeStyle = '#d90f2b';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 111, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffb800';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#0b0e14';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.stroke();

  return makeColorTex(c, maxAniso);
}

function drawFinNumberTex(team: TeamLivery, maxAniso: number): THREE.CanvasTexture {
  // 512x160 = exact 3.20:1 match to finDecalGeo PlaneGeometry(0.64, 0.20)
  const w = 512;
  const h = 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  if (team.id === 'silver') {
    // Authentic W17 jet-black carbon shark fin with outlined Petronas teal #63 (Photos 2 & 5)
    ctx.fillStyle = '#0c1015';
    ctx.fillRect(0, 0, w, h);
    drawCarbonWeave(ctx, w, h, 0.28);
    ctx.fillStyle = team.accent;
    ctx.fillRect(0, 0, w, 10);
    ctx.font = 'italic 800 112px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = team.accent;
    ctx.strokeText(String(team.number), w * 0.48, h * 0.58);
    ctx.fillStyle = '#0c1015';
    ctx.fillText(String(team.number), w * 0.48, h * 0.58);
    ctx.fillStyle = 'rgba(226,232,240,0.88)';
    ctx.font = 'italic 800 32px "Chakra Petch", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(team.driverCode, w - 22, 18);
    return makeColorTex(c, maxAniso);
  }

  if (team.id === 'bull') {
    // Sleek RB22 deep navy jacquard shark fin with crimson/gold top stripe & crisp white #1 / VER
    const fg = ctx.createLinearGradient(0, 0, w, h);
    fg.addColorStop(0, '#0d2c87');
    fg.addColorStop(0.6, '#081742');
    fg.addColorStop(1, '#040a1f');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, w, h);
    drawRbJacquardPattern(ctx, w, h, 0.18);

    ctx.fillStyle = '#d90f2b';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillStyle = '#ffb800';
    ctx.fillRect(0, 12, w, 6);

    ctx.font = 'italic 800 112px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffb800';
    ctx.strokeText(String(team.number), 38, h * 0.58);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(String(team.number), 38, h * 0.58);

    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.font = 'italic 800 38px "Chakra Petch", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(team.driverCode, w - 28, 28);
    return makeColorTex(c, maxAniso);
  }

  const baseBg = team.secondary;
  ctx.fillStyle = baseBg;
  ctx.fillRect(0, 0, w, h);
  drawCarbonWeave(ctx, w, h, 0.22);

  ctx.fillStyle = team.primary;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(295, 0);
  ctx.lineTo(228, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = team.accent;
  ctx.beginPath();
  ctx.moveTo(293, 0);
  ctx.lineTo(318, 0);
  ctx.lineTo(251, h);
  ctx.lineTo(226, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = contrastInk(baseBg);
  ctx.globalAlpha = 0.9;
  ctx.font = 'italic 800 38px "Chakra Petch", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(team.driverCode, w - 26, 20);
  ctx.globalAlpha = 1;

  const numInk = contrastInk(team.primary);
  ctx.font = 'italic 800 112px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = numInk === '#0f172a' ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.45)';
  ctx.strokeText(String(team.number), 30, h * 0.56);
  ctx.fillStyle = numInk;
  ctx.fillText(String(team.number), 30, h * 0.56);

  ctx.fillStyle = team.accent;
  ctx.fillRect(0, 0, w, 8);

  return makeColorTex(c, maxAniso);
}

function drawNoseNumberTex(team: TeamLivery, maxAniso: number): THREE.CanvasTexture {
  // Transparent 512x512 decal mapped onto the exact curved 0.264x0.266m nosecone patch
  // so the racing number looks painted directly onto the bodywork with zero floating square edges.
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const isCadillac = team.id === 'cadillac';
  const basePaint = isCadillac ? '#101318' : team.primary;
  const ink = isCadillac ? '#f8fafc' : contrastInk(basePaint);
  const outline = isCadillac
    ? '#0f172a'
    : ink === '#0f172a'
      ? 'rgba(255,255,255,0.92)'
      : 'rgba(10,14,22,0.88)';

  // Crisp subtle accent racing stripe underneath & above the number (no solid square sticker box!)
  if (isCadillac) {
    // Sleek compact dark crest strip so the white number pops cleanly across the black/white split
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(86, 108);
    ctx.lineTo(426, 108);
    ctx.lineTo(400, 404);
    ctx.lineTo(112, 404);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 10;
    ctx.stroke();
  } else {
    ctx.fillStyle = team.accent;
    ctx.fillRect(154, 412, 204, 18);
  }

  ctx.font = 'italic 800 288px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 22;
  ctx.strokeStyle = outline;
  ctx.strokeText(String(team.number), size * 0.5, size * 0.5);
  ctx.fillStyle = ink;
  ctx.fillText(String(team.number), size * 0.5, size * 0.5);

  return makeColorTex(c, maxAniso);
}

export function getLiveryTextureBundle(
  team: TeamLivery,
  cache: Map<string, LiveryTextureBundle>,
  maxAniso = 8
): LiveryTextureBundle {
  const key = buildLiveryTextureKey(team);
  const existing = cache.get(key);
  if (existing) return existing;

  const spRight = drawSidepodMaps(team, 'right', maxAniso);
  const spLeft = drawSidepodMaps(team, 'left', maxAniso);
  const engRight = drawEngineCoverTexture(team, 'right', maxAniso);
  const engLeft = drawEngineCoverTexture(team, 'left', maxAniso);
  const nose = drawNoseWrapMaps(team, maxAniso);
  const rwFlap = drawRearWingFlapTexture(team, maxAniso);
  const rwEpRight = drawRearWingEndplateTexture(team, 'right', maxAniso);
  const rwEpLeft = drawRearWingEndplateTexture(team, 'left', maxAniso);
  const wheelCover = drawWheelCoverTexture(team, maxAniso);
  const finNumber = drawFinNumberTex(team, maxAniso);
  const noseNumber = drawNoseNumberTex(team, maxAniso);

  const bundle: LiveryTextureBundle = {
    key,
    sidepodRight: spRight.color,
    sidepodLeft: spLeft.color,
    sidepodRoughRight: spRight.rough,
    sidepodRoughLeft: spLeft.rough,
    engineRight: engRight,
    engineLeft: engLeft,
    noseMap: nose.color,
    noseRoughMap: nose.rough,
    rearWingFlap: rwFlap,
    rearWingEndplateRight: rwEpRight,
    rearWingEndplateLeft: rwEpLeft,
    wheelCover,
    finNumber,
    noseNumber,
    dispose: () => {
      spRight.color.dispose();
      spRight.rough.dispose();
      spLeft.color.dispose();
      spLeft.rough.dispose();
      engRight.dispose();
      engLeft.dispose();
      nose.color.dispose();
      nose.rough.dispose();
      rwFlap.dispose();
      rwEpRight.dispose();
      rwEpLeft.dispose();
      wheelCover.dispose();
      finNumber.dispose();
      noseNumber.dispose();
    },
  };

  cache.set(key, bundle);
  return bundle;
}

export function disposeLiveryTextureCache(cache: Map<string, LiveryTextureBundle>): void {
  for (const bundle of cache.values()) {
    bundle.dispose();
  }
  cache.clear();
}
