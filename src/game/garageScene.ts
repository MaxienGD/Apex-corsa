import * as THREE from 'three';
import { buildF1CarMesh, CarMeshRig, SharedCarAssets } from './carModel';
import { buildLiverySignature } from './livery';
import { COMPOUND_META, TeamLivery, TireCompound } from './types';
import {
  createBrushedWallPbrMaps,
  createCarbonNormalMap,
  createConcretePbrMaps,
  createEpoxyFloorPbrMaps,
} from './pbrMaterials';
import { createCarbonTexture } from './textures';

function createEpoxyBayFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich satin slate-grey F1 garage epoxy floor (holds golden sun pool & crisp car shadows without blowing out white)
  ctx.fillStyle = '#5c6672';
  ctx.fillRect(0, 0, size, size);

  // Subtle checkerboard resin sheen variation
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);

  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const light = Math.random() > 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp modular expansion joints
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = (i * size) / 4;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

function createGarageWallPanelTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Architectural mid-slate composite F1 pit wall panels (provides strong depth against car paint & lightbox)
  ctx.fillStyle = '#4c5663';
  ctx.fillRect(0, 0, w, h);

  // Subtle upper vertical light-gradient across panels
  const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
  wallGrad.addColorStop(0, 'rgba(255,255,255,0.08)');
  wallGrad.addColorStop(0.65, 'rgba(15,23,42,0.0)');
  wallGrad.addColorStop(1, 'rgba(15,23,42,0.22)');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Dark charcoal lower dado plinth band
  ctx.fillStyle = '#1b2029';
  ctx.fillRect(0, h - 62, w, 62);

  // Brushed aluminum horizontal trim strip
  ctx.fillStyle = '#9aa5b4';
  ctx.fillRect(0, h - 65, w, 3);

  // Crisp vertical panel seams with recessed shadow
  for (let x = 0; x <= w; x += 64) {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, 0);
    ctx.lineTo(x + 2, h);
    ctx.stroke();
  }

  // Horizontal reveal seam
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, Math.floor(h * 0.44));
  ctx.lineTo(w, Math.floor(h * 0.44));
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createOutdoorSkyBackdropTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich golden-afternoon circuit sky outside the open pit-lane exit doorway
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#2c5a99');
  grad.addColorStop(0.42, '#73a6d8');
  grad.addColorStop(0.68, '#f0be7d');
  grad.addColorStop(0.84, '#ffdca0');
  grad.addColorStop(1.0, '#5a616c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Warm sun disc glowing right above pit lane horizon
  const sunGrad = ctx.createRadialGradient(w * 0.56, h * 0.62, 6, w * 0.56, h * 0.62, 130);
  sunGrad.addColorStop(0.0, 'rgba(255, 252, 230, 0.98)');
  sunGrad.addColorStop(0.24, 'rgba(255, 214, 132, 0.72)');
  sunGrad.addColorStop(0.6, 'rgba(255, 190, 102, 0.22)');
  sunGrad.addColorStop(1.0, 'rgba(255, 180, 90, 0.0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, w, h);

  // Distant grandstand roof & trees silhouette across main straight
  ctx.fillStyle = 'rgba(38, 48, 62, 0.55)';
  ctx.fillRect(0, h - 56, w, 16);
  ctx.fillStyle = 'rgba(51, 65, 85, 0.42)';
  for (let x = 0; x < w; x += 28) {
    ctx.fillRect(x, h - 42, 18, 22);
  }

  // Pit wall concrete barrier & red/white track curbing
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, h - 22, w, 22);
  for (let x = 0; x < w; x += 36) {
    ctx.fillStyle = x % 72 === 0 ? '#dc2626' : '#f1f5f9';
    ctx.fillRect(x, h - 22, 36, 5);
  }

  // Catch-fence vertical posts
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  for (let x = 0; x < w; x += 48) {
    ctx.fillRect(x, h - 68, 2, 46);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunlightPoolTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, 'rgba(255, 208, 128, 0.0)');
  grad.addColorStop(0.32, 'rgba(255, 208, 128, 0.25)');
  grad.addColorStop(0.68, 'rgba(255, 214, 138, 0.48)');
  grad.addColorStop(1.0, 'rgba(255, 228, 168, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(18, 0, w - 36, h);

  // Soft feathered side edges
  ctx.globalCompositeOperation = 'destination-out';
  const sideGradL = ctx.createLinearGradient(0, 0, 68, 0);
  sideGradL.addColorStop(0, 'rgba(0,0,0,1)');
  sideGradL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sideGradL;
  ctx.fillRect(0, 0, 68, h);

  const sideGradR = ctx.createLinearGradient(w - 68, 0, w, 0);
  sideGradR.addColorStop(0, 'rgba(0,0,0,0)');
  sideGradR.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = sideGradR;
  ctx.fillRect(w - 68, 0, 68, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTelemetryScreenTexture(accentHex = '#e10600'): THREE.CanvasTexture {
  const w = 256;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#141c28';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 22, w, 2);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('APEX CORSA · PIT WALL', 10, 16);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1;
  for (let y = 44; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(w - 8, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 8; x < w - 8; x += 6) {
    const t = (x - 8) / (w - 16);
    const y = 92 - Math.sin(t * Math.PI * 3.1) * 28 - Math.cos(t * Math.PI * 7.2) * 10;
    if (x === 8) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 8; x < w - 8; x += 6) {
    const t = (x - 8) / (w - 16);
    const y = 128 + Math.sin(t * Math.PI * 4.5 + 1.0) * 16;
    if (x === 8) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#22c55e';
  ctx.fillRect(14, 140, 56, 8);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(78, 140, 42, 8);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(128, 140, 34, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTeamHeaderTexture(name: string, chassis: string, accentHex: string): THREE.CanvasTexture {
  const w = 1024;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#12161f';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, w, 14);
  ctx.fillRect(0, h - 10, w, 10);

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(140, 14);
  ctx.lineTo(100, h - 10);
  ctx.lineTo(0, h - 10);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(w, 14);
  ctx.lineTo(w - 140, 14);
  ctx.lineTo(w - 100, h - 10);
  ctx.lineTo(w, h - 10);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.toUpperCase(), w / 2, h / 2 - 8);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 24px monospace';
  ctx.fillText(`${chassis}  ·  GARAGE BAY 01`, w / 2, h / 2 + 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPitLaneThresholdTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillRect(0, h - 12, w, 12);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P I T   L A N E', w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunbeamConeTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, 'rgba(255, 224, 152, 0.28)');
  g.addColorStop(0.55, 'rgba(255, 206, 122, 0.12)');
  g.addColorStop(1.0, 'rgba(255, 198, 112, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftBlobShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(0, 0, 0, 0.96)');
  g.addColorStop(0.32, 'rgba(2, 4, 8, 0.78)');
  g.addColorStop(0.62, 'rgba(3, 5, 10, 0.32)');
  g.addColorStop(1.0, 'rgba(3, 5, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChassisContactShadowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Broad soft ambient occlusion under floor & sidepods
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(0.95, 2.02);
  const bodyG = ctx.createRadialGradient(0, 0, 14, 0, 0, 114);
  bodyG.addColorStop(0.0, 'rgba(0, 0, 0, 0.92)');
  bodyG.addColorStop(0.45, 'rgba(2, 3, 6, 0.72)');
  bodyG.addColorStop(0.76, 'rgba(3, 5, 10, 0.24)');
  bodyG.addColorStop(1.0, 'rgba(3, 5, 10, 0.0)');
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.arc(0, 0, 114, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tight inner floor shadow core directly under the Venturi floor & nose cone
  ctx.save();
  ctx.translate(w / 2, h / 2 - 4);
  ctx.scale(0.6, 2.15);
  const coreG = ctx.createRadialGradient(0, 0, 8, 0, 0, 92);
  coreG.addColorStop(0.0, 'rgba(0, 0, 0, 0.85)');
  coreG.addColorStop(0.6, 'rgba(0, 0, 0, 0.35)');
  coreG.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle front wing & rear wing ground shadow pools
  const drawSoftEllipse = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const eg = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
    eg.addColorStop(0, `rgba(0, 0, 0, ${alpha})`);
    eg.addColorStop(0.58, `rgba(2, 3, 6, ${alpha * 0.52})`);
    eg.addColorStop(1, 'rgba(2, 3, 6, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawSoftEllipse(w / 2, 72, 110, 38, 0.72); // front wing
  drawSoftEllipse(w / 2, h - 66, 82, 42, 0.68); // rear wing & diffuser

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class GarageShowroom {
  public readonly scene: THREE.Scene;
  private carAnchor: THREE.Group;
  private carRig: CarMeshRig | null = null;
  private teamAccentMat: THREE.MeshStandardMaterial;
  private accentLight: THREE.PointLight;
  private rearBackdropLight: THREE.PointLight;
  private sunKeyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private overheadGroup: THREE.Group;
  private sunPoolMat: THREE.MeshBasicMaterial;
  private sunShaftMat: THREE.MeshBasicMaterial;
  private headerMat: THREE.MeshStandardMaterial;
  private headerTex: THREE.CanvasTexture | null = null;
  private currentHeaderKey = '';
  private currentPrimaryColor = new THREE.Color('#e10600');
  private currentAccentColor = new THREE.Color('#facc15');
  private currentLiverySig = '';
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(envMap: THREE.Texture | null, isSoftwareGl: boolean) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#181d26');
    this.scene.fog = new THREE.FogExp2(0x1f2633, 0.011);
    if (envMap) {
      this.scene.environment = envMap;
    }

    const trackD = <T extends { dispose: () => void }>(d: T): T => {
      this.disposables.push(d);
      return d;
    };

    // --- LIGHTING: Rich warm golden sunlight pouring through open +Z doorway directly onto the nose! ---
    const sunKeyLight = new THREE.DirectionalLight(0xffd591, 3.4);
    sunKeyLight.position.set(2.8, 4.4, 13.0);
    sunKeyLight.target.position.set(0, 0.28, 1.15);
    sunKeyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      sunKeyLight.shadow.mapSize.set(1024, 1024);
      sunKeyLight.shadow.radius = 2.0;
      sunKeyLight.shadow.camera.near = 2;
      sunKeyLight.shadow.camera.far = 26;
      sunKeyLight.shadow.camera.left = -6.2;
      sunKeyLight.shadow.camera.right = 6.2;
      sunKeyLight.shadow.camera.top = 6.2;
      sunKeyLight.shadow.camera.bottom = -6.2;
      sunKeyLight.shadow.bias = -0.00025;
      sunKeyLight.shadow.normalBias = 0.02;
    }
    this.sunKeyLight = sunKeyLight;
    this.scene.add(sunKeyLight);
    this.scene.add(sunKeyLight.target);

    // Balanced cool garage shade contrasting cleanly against the golden doorway sunlight
    const hemi = new THREE.HemisphereLight(0xc7dcff, 0x2f3744, 0.52);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    // Cool overhead rear fill sculpting the rear wing, beam wing & coke-bottle bodywork
    const bayFill = new THREE.DirectionalLight(0xdce8f8, 0.62);
    bayFill.position.set(-4.5, 5.8, -6.2);
    this.scene.add(bayFill);

    // Subtle team-tinted bay accent light (amplifies on race launch rev sequence)
    this.accentLight = new THREE.PointLight(0xe10600, 6.5, 18, 1.4);
    this.accentLight.position.set(-5.2, 2.2, -3.2);
    this.scene.add(this.accentLight);

    this.rearBackdropLight = new THREE.PointLight(0xe10600, 4.5, 20, 1.4);
    this.rearBackdropLight.position.set(0, 3.4, -6.5);
    this.scene.add(this.rearBackdropLight);

    this.teamAccentMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xe10600,
        emissive: 0xe10600,
        emissiveIntensity: 1.05,
        roughness: 0.25,
      })
    );

    const floorTex = trackD(createEpoxyBayFloorTexture());
    const wallTex = trackD(createGarageWallPanelTexture());
    const skyTex = trackD(createOutdoorSkyBackdropTexture());
    const screenTex = trackD(createTelemetryScreenTexture());
    const thresholdTex = trackD(createPitLaneThresholdTexture());
    const sunPoolTex = trackD(createSunlightPoolTexture());
    const sunConeTex = trackD(createSunbeamConeTexture());

    const pbrAniso = isSoftwareGl ? 1 : 8;
    const floorPbr = createEpoxyFloorPbrMaps(pbrAniso, 5, 5);
    const wallPbr = createBrushedWallPbrMaps(pbrAniso, 3, 1);
    const tarmacPbr = createConcretePbrMaps(pbrAniso, 6, 4);
    const bayCarbonTex = trackD(createCarbonTexture(pbrAniso));
    bayCarbonTex.repeat.set(14, 28);
    const bayCarbonNormal = trackD(createCarbonNormalMap(pbrAniso));
    bayCarbonNormal.repeat.set(14, 28);
    const blobShadowTex = trackD(createSoftBlobShadowTexture());
    const chassisShadowTex = trackD(createChassisContactShadowTexture());
    trackD(floorPbr.normalMap);
    trackD(floorPbr.roughnessMap);
    trackD(wallPbr.normalMap);
    trackD(wallPbr.roughnessMap);
    trackD(tarmacPbr.normalMap);
    trackD(tarmacPbr.roughnessMap);

    const floorMat = trackD(
      new THREE.MeshPhysicalMaterial({
        map: floorTex,
        normalMap: floorPbr.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: floorPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.14,
        clearcoat: 0.42,
        clearcoatRoughness: 0.22,
        envMapIntensity: 1.05,
      })
    );
    const tarmacMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0x454c57,
        normalMap: tarmacPbr.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: tarmacPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
        envMapIntensity: 0.75,
      })
    );
    const wallMat = trackD(
      new THREE.MeshStandardMaterial({
        map: wallTex,
        normalMap: wallPbr.normalMap,
        normalScale: new THREE.Vector2(0.68, 0.68),
        roughnessMap: wallPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.24,
        envMapIntensity: 0.9,
      })
    );
    const steelMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0x1f2631, roughness: 0.44, metalness: 0.72 })
    );
    const chromeMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0xd0d7e2, roughness: 0.22, metalness: 0.88 })
    );
    const darkTrimMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0x141921, roughness: 0.66, metalness: 0.36 })
    );
    const cabinetMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0x2a3240, roughness: 0.38, metalness: 0.32 })
    );
    const ledWhiteMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xeef3fb,
        emissive: 0xe8f0ff,
        emissiveIntensity: 1.25,
        roughness: 0.18,
      })
    );

    // --- 1. SPACIOUS F1 PIT GARAGE BAY (wide clearance so orbiting never hits a wall or rack!) ---
    const bayW = 16.4;
    const bayD = 16.8;
    const bayH = 6.0;
    const doorW = 12.2;
    const doorH = 4.4;
    const zBack = -bayD / 2; // -8.4
    const zFront = bayD / 2; // +8.4 (open sunlit pit-lane exit doorway car faces!)

    // Satin slate-grey epoxy garage floor
    const floorGeo = trackD(new THREE.PlaneGeometry(bayW, bayD));
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Sunlit exterior pit-lane tarmac apron right outside the open +Z doorway
    const apronGeo = trackD(new THREE.PlaneGeometry(46, 24));
    apronGeo.rotateX(-Math.PI / 2);
    const apron = new THREE.Mesh(apronGeo, tarmacMat);
    apron.position.set(0, -0.01, zFront + 12.0);
    apron.receiveShadow = true;
    this.scene.add(apron);

    // Golden-afternoon sky + pit wall barrier panorama outside the open exit doorway
    const skyBackdrop = new THREE.Mesh(
      trackD(new THREE.PlaneGeometry(48, 20)),
      trackD(new THREE.MeshBasicMaterial({ map: skyTex, fog: false }))
    );
    skyBackdrop.position.set(0, 8.2, zFront + 23.0);
    skyBackdrop.rotation.y = Math.PI;
    this.scene.add(skyBackdrop);

    // Crisp red "PIT LANE" threshold stripe across the open bay doorway
    const thresholdGeo = trackD(new THREE.PlaneGeometry(doorW, 0.94));
    thresholdGeo.rotateX(-Math.PI / 2);
    const threshold = new THREE.Mesh(
      thresholdGeo,
      trackD(new THREE.MeshStandardMaterial({ map: thresholdTex, roughness: 0.45, metalness: 0.06 }))
    );
    threshold.position.set(0, 0.008, zFront - 0.16);
    threshold.receiveShadow = true;
    this.scene.add(threshold);

    // Sleek dark carbon-weave pit-bay service mat framed by the glowing team positioning box
    const bayMatGeo = trackD(new THREE.PlaneGeometry(3.16, 6.2));
    bayMatGeo.rotateX(-Math.PI / 2);
    const bayMat = new THREE.Mesh(
      bayMatGeo,
      trackD(
        new THREE.MeshPhysicalMaterial({
          color: 0x222833,
          map: bayCarbonTex,
          normalMap: bayCarbonNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.62,
          metalness: 0.22,
          clearcoat: 0.24,
          clearcoatRoughness: 0.36,
          envMapIntensity: 0.72,
        })
      )
    );
    bayMat.position.set(0, 0.004, 0.0);
    bayMat.receiveShadow = true;
    this.scene.add(bayMat);

    // Pit-bay car positioning box framing the centered car on the epoxy floor
    const boxLineSideGeo = trackD(new THREE.PlaneGeometry(0.11, 6.2));
    boxLineSideGeo.rotateX(-Math.PI / 2);
    const boxLineEndGeo = trackD(new THREE.PlaneGeometry(3.24, 0.11));
    boxLineEndGeo.rotateX(-Math.PI / 2);
    for (const sx of [-1, 1]) {
      const sideStripe = new THREE.Mesh(boxLineSideGeo, this.teamAccentMat);
      sideStripe.position.set(sx * 1.58, 0.007, 0.0);
      this.scene.add(sideStripe);
    }
    const rearStopLine = new THREE.Mesh(boxLineEndGeo, this.teamAccentMat);
    rearStopLine.position.set(0, 0.007, -3.1);
    this.scene.add(rearStopLine);
    // Pit guide centerline strictly outside the service mat leading out to the pit lane
    const centerLineGeo = trackD(new THREE.PlaneGeometry(0.06, 4.65));
    centerLineGeo.rotateX(-Math.PI / 2);
    const centerLine = new THREE.Mesh(
      centerLineGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.52 }))
    );
    centerLine.position.set(0, 0.006, 5.46);
    this.scene.add(centerLine);

    // Warm golden sunlight pool streaming inward across the floor (kept BELOW contact shadows so car stays deeply grounded)
    const poolGeo = trackD(new THREE.PlaneGeometry(6.6, 10.6));
    poolGeo.rotateX(-Math.PI / 2);
    this.sunPoolMat = trackD(
      new THREE.MeshBasicMaterial({
        map: sunPoolTex,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const sunPool = new THREE.Mesh(poolGeo, this.sunPoolMat);
    sunPool.position.set(0.32, 0.008, 3.25);
    this.scene.add(sunPool);

    // Realistic soft multi-layer contact shadows beneath chassis, wings, and all 4 tires
    const chassisShadowMat = trackD(
      new THREE.MeshBasicMaterial({
        map: chassisShadowTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    const chassisShadowGeo = trackD(new THREE.PlaneGeometry(2.75, 5.3));
    chassisShadowGeo.rotateX(-Math.PI / 2);
    const chassisShadow = new THREE.Mesh(chassisShadowGeo, chassisShadowMat);
    chassisShadow.position.set(0, 0.011, 0.02);
    this.scene.add(chassisShadow);

    const tireShadowMat = trackD(
      new THREE.MeshBasicMaterial({
        map: blobShadowTex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    const frontTireShadowGeo = trackD(new THREE.PlaneGeometry(0.84, 1.18));
    frontTireShadowGeo.rotateX(-Math.PI / 2);
    const rearTireShadowGeo = trackD(new THREE.PlaneGeometry(0.94, 1.26));
    rearTireShadowGeo.rotateX(-Math.PI / 2);
    const frontCoreGeo = trackD(new THREE.PlaneGeometry(0.42, 0.56));
    frontCoreGeo.rotateX(-Math.PI / 2);
    const rearCoreGeo = trackD(new THREE.PlaneGeometry(0.5, 0.62));
    rearCoreGeo.rotateX(-Math.PI / 2);
    for (const [wx, wz, isFront] of [
      [-0.92, 1.38, true],
      [0.92, 1.38, true],
      [-0.9, -1.48, false],
      [0.9, -1.48, false],
    ] as const) {
      const tShadow = new THREE.Mesh(isFront ? frontTireShadowGeo : rearTireShadowGeo, tireShadowMat);
      tShadow.position.set(wx, 0.013, wz);
      this.scene.add(tShadow);
      const tCore = new THREE.Mesh(isFront ? frontCoreGeo : rearCoreGeo, tireShadowMat);
      tCore.position.set(wx, 0.014, wz);
      this.scene.add(tCore);
    }

    // Soft slanted volumetric sunbeam pouring down from the upper doorway edge onto the nose
    const shaftGeo = trackD(new THREE.PlaneGeometry(5.2, 8.8));
    this.sunShaftMat = trackD(
      new THREE.MeshBasicMaterial({
        map: sunConeTex,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const sunShaft = new THREE.Mesh(shaftGeo, this.sunShaftMat);
    sunShaft.position.set(0.55, 2.25, 4.45);
    sunShaft.rotation.x = 0.88;
    sunShaft.rotation.y = -0.14;
    this.scene.add(sunShaft);

    // Back wall (-Z) and side walls (-X, +X)
    const backWall = new THREE.Mesh(trackD(new THREE.PlaneGeometry(bayW, bayH)), wallMat);
    backWall.position.set(0, bayH / 2, zBack);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const leftWall = new THREE.Mesh(trackD(new THREE.PlaneGeometry(bayD, bayH)), wallMat);
    leftWall.position.set(-bayW / 2, bayH / 2, 0);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(trackD(new THREE.PlaneGeometry(bayD, bayH)), wallMat);
    rightWall.position.set(bayW / 2, bayH / 2, 0);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    // Front wall (+Z) built WITH a wide open exit/entry bay doorway facing the pit lane
    const pierW = (bayW - doorW) / 2;
    const lintelH = bayH - doorH;
    for (const sx of [-1, 1]) {
      const pier = new THREE.Mesh(trackD(new THREE.BoxGeometry(pierW, bayH, 0.36)), wallMat);
      pier.position.set(sx * (doorW / 2 + pierW / 2), bayH / 2, zFront);
      this.scene.add(pier);

      const jamb = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.28, doorH, 0.44)), steelMat);
      jamb.position.set(sx * (doorW / 2 - 0.1), doorH / 2, zFront);
      this.scene.add(jamb);
    }
    const lintel = new THREE.Mesh(trackD(new THREE.BoxGeometry(doorW + 0.4, lintelH, 0.42)), darkTrimMat);
    lintel.position.set(0, doorH + lintelH / 2, zFront);
    this.scene.add(lintel);

    // Rolled-up bay shutter drum neatly tucked under the doorway lintel
    const drumGeo = trackD(new THREE.CylinderGeometry(0.3, 0.3, doorW - 0.2, 16));
    drumGeo.rotateZ(Math.PI / 2);
    const drum = new THREE.Mesh(drumGeo, steelMat);
    drum.position.set(0, doorH + 0.04, zFront - 0.32);
    this.scene.add(drum);

    // Team header fascia board across the back wall & sleek side accent rails
    this.headerMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.18 })
    );
    const backHeader = new THREE.Mesh(trackD(new THREE.PlaneGeometry(9.6, 1.5)), this.headerMat);
    backHeader.position.set(0, 4.18, zBack + 0.08);
    this.scene.add(backHeader);

    const sideBandGeo = trackD(new THREE.BoxGeometry(0.06, 0.16, bayD - 1.0));
    for (const sx of [-1, 1]) {
      const band = new THREE.Mesh(sideBandGeo, this.teamAccentMat);
      band.position.set(sx * (bayW / 2 - 0.05), 3.72, 0);
      this.scene.add(band);
    }

    // --- 2. OVERHEAD GANTRY & ILLUMINATED LIGHTBOX CANOPY (hidden smoothly on top-down orbit) ---
    this.overheadGroup = new THREE.Group();
    this.scene.add(this.overheadGroup);

    const ceiling = new THREE.Mesh(trackD(new THREE.PlaneGeometry(bayW, bayD)), darkTrimMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = bayH;
    this.overheadGroup.add(ceiling);

    const canopyFrame = new THREE.Mesh(trackD(new THREE.BoxGeometry(4.4, 0.22, 6.4)), darkTrimMat);
    canopyFrame.position.set(0, 4.5, 0.2);
    this.overheadGroup.add(canopyFrame);

    const canopyGlowGeo = trackD(new THREE.PlaneGeometry(4.0, 6.0));
    canopyGlowGeo.rotateX(Math.PI / 2);
    const canopyGlow = new THREE.Mesh(canopyGlowGeo, ledWhiteMat);
    canopyGlow.position.set(0, 4.38, 0.2);
    this.overheadGroup.add(canopyGlow);

    const canopyRimGeo = trackD(new THREE.BoxGeometry(0.08, 0.16, 6.48));
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(canopyRimGeo, this.teamAccentMat);
      rim.position.set(sx * 2.22, 4.5, 0.2);
      this.overheadGroup.add(rim);
    }

    const trussGeo = trackD(new THREE.BoxGeometry(bayW, 0.24, 0.22));
    for (const tz of [-4.8, 0.2, 4.9]) {
      const truss = new THREE.Mesh(trussGeo, steelMat);
      truss.position.set(0, bayH - 0.52, tz);
      this.overheadGroup.add(truss);
    }
    // Flanking overhead linear LED light strips for realistic clear-coat showroom reflections
    const ledStripBodyGeo = trackD(new THREE.BoxGeometry(0.18, 0.08, 12.6));
    const ledStripGlowGeo = trackD(new THREE.PlaneGeometry(0.14, 12.4));
    ledStripGlowGeo.rotateX(Math.PI / 2);
    for (const lx of [-5.8, -3.85, 3.85, 5.8]) {
      const body = new THREE.Mesh(ledStripBodyGeo, steelMat);
      body.position.set(lx, 5.18, 0.1);
      this.overheadGroup.add(body);
      const glow = new THREE.Mesh(ledStripGlowGeo, ledWhiteMat);
      glow.position.set(lx, 5.135, 0.1);
      this.overheadGroup.add(glow);
    }
    const crossLedGeo = trackD(new THREE.PlaneGeometry(6.8, 0.14));
    crossLedGeo.rotateX(Math.PI / 2);
    for (const cz of [-4.35, 4.35]) {
      const crossGlow = new THREE.Mesh(crossLedGeo, ledWhiteMat);
      crossGlow.position.set(0, 5.33, cz);
      this.overheadGroup.add(crossGlow);
    }
    const rodGeo = trackD(new THREE.CylinderGeometry(0.03, 0.03, 1.45, 6));
    for (const rx of [-1.9, 1.9]) {
      for (const rz of [-2.4, 2.8]) {
        const rod = new THREE.Mesh(rodGeo, steelMat);
        rod.position.set(rx, 5.22, rz);
        this.overheadGroup.add(rod);
      }
    }

    // --- 3. PERIMETER F1 GARAGE EQUIPMENT (pushed cleanly to walls so camera never clips props!) ---
    const backCredenza = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.8, 1.05, 0.78)), cabinetMat);
    backCredenza.position.set(0, 0.525, zBack + 0.45);
    backCredenza.receiveShadow = true;
    this.scene.add(backCredenza);
    const backCounterTop = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.9, 0.06, 0.84)), chromeMat);
    backCounterTop.position.set(0, 1.08, zBack + 0.47);
    this.scene.add(backCounterTop);

    const screenMat = trackD(
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.75,
        roughness: 0.16,
      })
    );
    const wallScreenFrame = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.8, 1.65, 0.1)), darkTrimMat);
    wallScreenFrame.position.set(0, 2.35, zBack + 0.1);
    this.scene.add(wallScreenFrame);
    const wallScreen = new THREE.Mesh(trackD(new THREE.PlaneGeometry(3.6, 1.48)), screenMat);
    wallScreen.position.set(0, 2.35, zBack + 0.16);
    this.scene.add(wallScreen);

    // Left wall: Engineer telemetry desk & triple live pit-wall screens
    const leftDesk = new THREE.Group();
    leftDesk.position.set(-7.15, 0, -0.4);
    this.scene.add(leftDesk);

    const deskBody = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.1, 1.05, 5.2)), cabinetMat);
    deskBody.position.y = 0.525;
    deskBody.receiveShadow = true;
    leftDesk.add(deskBody);
    const deskTop = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.18, 0.06, 5.28)), darkTrimMat);
    deskTop.position.y = 1.08;
    leftDesk.add(deskTop);
    const deskTrim = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.06, 0.09, 5.2)), this.teamAccentMat);
    deskTrim.position.set(0.56, 0.94, 0);
    leftDesk.add(deskTrim);

    for (const mz of [-1.4, 0.0, 1.4]) {
      const mFrame = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.08, 0.76, 1.16)), darkTrimMat);
      mFrame.position.set(-0.22, 1.65, mz);
      leftDesk.add(mFrame);
      const mScreen = new THREE.Mesh(trackD(new THREE.PlaneGeometry(1.06, 0.66)), screenMat);
      mScreen.position.set(-0.17, 1.65, mz);
      mScreen.rotation.y = Math.PI / 2;
      leftDesk.add(mScreen);
      const mPost = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 8)), steelMat);
      mPost.position.set(-0.22, 1.28, mz);
      leftDesk.add(mPost);
    }

    // Left-front wall corner: Grounded Spare Front-Wing Stand
    const wingStand = new THREE.Group();
    wingStand.position.set(-6.0, 0, 5.0);
    wingStand.rotation.y = 0.58;
    this.scene.add(wingStand);
    const wsBase = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.85, 0.09, 0.72)), steelMat);
    wsBase.position.y = 0.045;
    wingStand.add(wsBase);
    for (const wx of [-0.68, 0.68]) {
      const upright = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.08, 0.96, 0.08)), darkTrimMat);
      upright.position.set(wx, 0.52, 0);
      wingStand.add(upright);
    }
    const spareWing = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.9, 0.28, 0.34)), darkTrimMat);
    spareWing.position.set(0, 0.64, 0.14);
    spareWing.rotation.x = 0.36;
    wingStand.add(spareWing);
    const spareWingTrim = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.92, 0.045, 0.07)), this.teamAccentMat);
    spareWingTrim.position.set(0, 0.74, 0.26);
    wingStand.add(spareWingTrim);

    // Right wall: Stacked Tire Warmer Rack (pushed out to x = +7.1 so camera orbit stays 100% clear!)
    const warmerLedMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 1.8,
        roughness: 0.2,
        toneMapped: false,
      })
    );
    const addPropShadow = (parent: THREE.Object3D, w: number, d: number, opacity = 0.6) => {
      const sGeo = trackD(new THREE.PlaneGeometry(w, d));
      sGeo.rotateX(-Math.PI / 2);
      const sMat = trackD(
        new THREE.MeshBasicMaterial({
          map: blobShadowTex,
          transparent: true,
          opacity,
          depthWrite: false,
        })
      );
      const sm = new THREE.Mesh(sGeo, sMat);
      sm.position.set(0, 0.008, 0);
      parent.add(sm);
    };

    const blanketTireGeo = trackD(new THREE.CylinderGeometry(0.36, 0.36, 0.38, 18));
    blanketTireGeo.rotateZ(Math.PI / 2);
    const blanketMat = trackD(new THREE.MeshStandardMaterial({ color: 0x181c23, roughness: 0.92 }));
    const compStripeGeo = trackD(new THREE.TorusGeometry(0.28, 0.024, 8, 22));
    compStripeGeo.rotateY(Math.PI / 2);
    const compColors = [COMPOUND_META.soft.color, COMPOUND_META.medium.color, COMPOUND_META.hard.color];
    const compMats = compColors.map((c) => trackD(new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 })));

    const buildTireRack = (x: number, z: number, rotY: number) => {
      const rack = new THREE.Group();
      rack.position.set(x, 0, z);
      rack.rotation.y = rotY;
      this.scene.add(rack);
      addPropShadow(rack, 4.1, 1.35, 0.55);

      const poleGeo = trackD(new THREE.BoxGeometry(0.07, 2.08, 0.07));
      for (const rx of [-1.75, 1.75]) {
        for (const rz of [-0.36, 0.36]) {
          const pole = new THREE.Mesh(poleGeo, chromeMat);
          pole.position.set(rx, 1.04, rz);
          rack.add(pole);
        }
      }
      const railGeo = trackD(new THREE.BoxGeometry(3.6, 0.055, 0.055));
      for (const by of [0.36, 1.15, 1.94]) {
        for (const bz of [-0.3, 0.3]) {
          const rail = new THREE.Mesh(railGeo, chromeMat);
          rail.position.set(0, by, bz);
          rack.add(rail);
        }
      }
      // Subtle top team accent crossbar & tire warmer controller LED bar
      const topAccent = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.6, 0.06, 0.08)), this.teamAccentMat);
      topAccent.position.set(0, 2.06, 0.34);
      rack.add(topAccent);
      const ctrlBox = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.32, 0.16, 0.12)), darkTrimMat);
      ctrlBox.position.set(1.75, 1.28, 0.42);
      rack.add(ctrlBox);
      const ctrlLed = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.18, 0.03, 0.02)), warmerLedMat);
      ctrlLed.position.set(1.75, 1.28, 0.485);
      rack.add(ctrlLed);

      for (let row = 0; row < 2; row++) {
        const y = row === 0 ? 0.72 : 1.5;
        for (let i = 0; i < 6; i++) {
          const tx = -1.3 + i * 0.52;
          const tire = new THREE.Mesh(blanketTireGeo, blanketMat);
          tire.position.set(tx, y, 0);
          rack.add(tire);
          const band = new THREE.Mesh(compStripeGeo, compMats[(i + row) % 3]);
          band.position.set(tx + 0.195, y, 0);
          rack.add(band);
        }
      }
    };

    buildTireRack(7.1, 0.6, -Math.PI / 2);
    buildTireRack(-7.1, -5.2, Math.PI / 2);

    // Right-rear wall: Rolling team-accent pit tool chest
    const chestGroup = new THREE.Group();
    chestGroup.position.set(7.05, 0, -4.4);
    chestGroup.rotation.y = -Math.PI / 2;
    this.scene.add(chestGroup);
    addPropShadow(chestGroup, 2.95, 1.25, 0.62);
    addPropShadow(leftDesk, 1.75, 5.8, 0.56);
    addPropShadow(wingStand, 2.25, 1.15, 0.54);
    const chestBody = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.4, 1.08, 0.72)), this.teamAccentMat);
    chestBody.position.y = 0.6;
    chestGroup.add(chestBody);
    const chestTop = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.46, 0.07, 0.76)), chromeMat);
    chestTop.position.y = 1.18;
    chestGroup.add(chestTop);
    const handleGeo = trackD(new THREE.BoxGeometry(2.05, 0.032, 0.04));
    for (let d = 0; d < 4; d++) {
      const h = new THREE.Mesh(handleGeo, chromeMat);
      h.position.set(0, 0.25 + d * 0.22, 0.37);
      chestGroup.add(h);
    }

    // Front quick-lift jack tucked near the right exit lane with solid dark wheels & handle
    const jackGroup = new THREE.Group();
    jackGroup.position.set(4.55, 0, 5.1);
    jackGroup.rotation.y = -0.62;
    this.scene.add(jackGroup);
    const jackWheelGeo = trackD(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12));
    jackWheelGeo.rotateZ(Math.PI / 2);
    for (const jx of [-0.24, 0.24]) {
      const jw = new THREE.Mesh(jackWheelGeo, darkTrimMat);
      jw.position.set(jx, 0.08, -0.14);
      jackGroup.add(jw);
    }
    const jackHandle = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.055, 0.055, 1.35)), steelMat);
    jackHandle.position.set(0, 0.22, 0.42);
    jackHandle.rotation.x = 0.24;
    jackGroup.add(jackHandle);
    const jackHead = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.56, 0.06, 0.3)), this.teamAccentMat);
    jackHead.position.set(0, 0.06, -0.2);
    jackGroup.add(jackHead);

    // Overhead pit-stop air-hose gantry boom arms
    const boomGeo = trackD(new THREE.BoxGeometry(0.08, 0.08, 3.2));
    for (const sx of [-1, 1]) {
      const boom = new THREE.Mesh(boomGeo, steelMat);
      boom.position.set(sx * 2.15, 4.24, 1.6);
      boom.rotation.z = sx * -0.12;
      this.overheadGroup.add(boom);
    }

    // --- 4. CENTERED CAR ANCHOR (nose pointing +Z directly at the open sunlit pit-lane doorway!) ---
    this.carAnchor = new THREE.Group();
    this.scene.add(this.carAnchor);
  }

  public setHeroCar(
    team: TeamLivery,
    compound: TireCompound,
    assets: SharedCarAssets,
    isSoftwareGl: boolean
  ): void {
    const teamColor = new THREE.Color(team.primary);
    const accentColor = new THREE.Color(team.accent || team.primary);
    const lum = teamColor.r * 0.299 + teamColor.g * 0.587 + teamColor.b * 0.114;
    const glowColor = lum < 0.12 ? accentColor.clone() : teamColor.clone();
    this.currentPrimaryColor.copy(glowColor);
    this.currentAccentColor.copy(accentColor);

    this.teamAccentMat.color.copy(glowColor);
    this.teamAccentMat.emissive.copy(glowColor);
    this.accentLight.color.copy(glowColor);
    this.rearBackdropLight.color.copy(glowColor);

    const chassis = team.chassisCode ?? '2026';
    const headerKey = `${team.name}|${chassis}|${glowColor.getHexString()}`;
    if (this.currentHeaderKey !== headerKey) {
      if (this.headerTex) {
        this.headerTex.dispose();
        this.headerTex = null;
      }
      this.headerTex = createTeamHeaderTexture(team.name, chassis, `#${glowColor.getHexString()}`);
      this.headerMat.map = this.headerTex;
      this.headerMat.needsUpdate = true;
      this.currentHeaderKey = headerKey;
    }

    const nextSig = buildLiverySignature(team, compound);
    if (this.currentLiverySig === nextSig && this.carRig) {
      return;
    }

    if (this.carRig) {
      this.carAnchor.remove(this.carRig.root);
      this.carRig.dispose();
      this.carRig = null;
    }

    this.carRig = buildF1CarMesh(team, compound, assets, !isSoftwareGl);
    this.carRig.root.position.set(0, 0.0, 0);
    this.carRig.root.rotation.set(0, 0, 0);
    this.carRig.rainLightMat.emissiveIntensity = 1.6;
    this.carAnchor.add(this.carRig.root);

    this.currentLiverySig = nextSig;
  }

  public setOverheadVisible(visible: boolean): void {
    this.overheadGroup.visible = visible;
  }

  public setLaunchGlow(intensity: number): void {
    const t = Math.max(0, Math.min(1.35, intensity));
    this.teamAccentMat.emissiveIntensity = 1.05 + t * 2.8;
    this.accentLight.intensity = 6.5 + t * 24;
    this.rearBackdropLight.intensity = 4.5 + t * 20;
    this.sunKeyLight.intensity = 3.4 - Math.min(0.8, t * 0.55);
    this.hemiLight.intensity = 0.52 - Math.min(0.2, t * 0.14);
    this.sunPoolMat.opacity = 0.36 - Math.min(0.18, t * 0.12);
    this.sunShaftMat.opacity = 0.16 - Math.min(0.08, t * 0.06);
    if (this.carRig) {
      this.carRig.rainLightMat.emissiveIntensity = 1.6 + t * 2.8;
      this.carRig.root.position.y = Math.sin(performance.now() * 0.09) * 0.007 * t;
    }
  }

  public setShadowQuality(mapSize: number, radius: number, isSoftwareGl: boolean): void {
    if (isSoftwareGl) {
      this.sunKeyLight.castShadow = false;
      return;
    }
    this.sunKeyLight.castShadow = true;
    if (
      this.sunKeyLight.shadow.mapSize.x !== mapSize ||
      this.sunKeyLight.shadow.mapSize.y !== mapSize
    ) {
      this.sunKeyLight.shadow.mapSize.set(mapSize, mapSize);
      this.sunKeyLight.shadow.map?.dispose();
      this.sunKeyLight.shadow.map = null;
    }
    this.sunKeyLight.shadow.radius = radius;
  }

  public dispose(): void {
    if (this.carRig) {
      this.carAnchor.remove(this.carRig.root);
      this.carRig.dispose();
      this.carRig = null;
    }
    if (this.headerTex) {
      this.headerTex.dispose();
      this.headerTex = null;
    }
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
