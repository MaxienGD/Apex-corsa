import * as THREE from 'three';
import { buildF1CarMesh, CarMeshRig, SharedCarAssets } from './carModel';
import { buildLiverySignature } from './livery';
import { COMPOUND_META, TeamLivery, TireCompound } from './types';

function createWarehouseFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Smooth dark epoxy concrete studio floor
  ctx.fillStyle = '#202630';
  ctx.fillRect(0, 0, size, size);

  // Subtle speckled concrete micro-grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 26 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 10}, 0.25)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Tile expansion joints
  ctx.strokeStyle = 'rgba(8, 10, 14, 0.55)';
  ctx.lineWidth = 3;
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

  // Subtle gloss variation panels
  ctx.fillStyle = 'rgba(255,255,255,0.018)';
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  return tex;
}

function createCorrugatedWallTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1d222b';
  ctx.fillRect(0, 0, w, h);

  // Vertical ribbed metal cladding
  for (let x = 0; x < w; x += 16) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.fillRect(x, 0, 6, h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(x + 8, 0, 6, h);
  }

  // Horizontal brushed seam
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.fillRect(0, Math.floor(h * 0.62), w, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  return tex;
}

function createShutterTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#28303d';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y, w, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, y + 12, w, 4);
  }

  // Frosted horizontal vision slots near top of bay door
  ctx.fillStyle = 'rgba(255, 200, 128, 0.28)';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(36 + i * 116, 42, 92, 18);
  }

  // Subtle bay chevron warning line at bottom
  for (let x = 0; x < w; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? '#f59e0b' : '#18181b';
    ctx.fillRect(x, h - 18, 32, 18);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTelemetryScreenTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, w, h);

  // Header bar
  ctx.fillStyle = '#141c28';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillStyle = '#e10600';
  ctx.fillRect(0, 22, w, 2);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('APEX CORSA · PIT TELEMETRY', 10, 16);

  // Subtle grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  for (let y = 44; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(w - 8, y);
    ctx.stroke();
  }

  // Speed trace (cyan)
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

  // ERS / brake trace (amber)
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

  // Side status bars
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

export class GarageShowroom {
  public readonly scene: THREE.Scene;
  private turntable: THREE.Group;
  private carRig: CarMeshRig | null = null;
  private teamAccentMat: THREE.MeshStandardMaterial;
  private accentLight: THREE.PointLight;
  private rearBackdropLight: THREE.PointLight;
  private floorWashMat: THREE.MeshBasicMaterial;
  private backWallMat: THREE.MeshStandardMaterial;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private overheadGroup: THREE.Group;
  private currentPrimaryColor = new THREE.Color('#e10600');
  private currentAccentColor = new THREE.Color('#facc15');
  private currentLiverySig = '';
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(envMap: THREE.Texture | null, isSoftwareGl: boolean) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1016');
    this.scene.fog = new THREE.FogExp2(0x0c1016, 0.032);
    if (envMap) {
      this.scene.environment = envMap;
    }

    const trackD = <T extends { dispose: () => void }>(d: T): T => {
      this.disposables.push(d);
      return d;
    };

    // --- LIGHTING RIG: Authentic F1 studio hangar softboxes + team accent rim ---
    const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.25);
    keyLight.position.set(4.5, 11.5, 6.0);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    this.keyLight = keyLight;
    this.scene.add(keyLight);

    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x1e2430, 0.78);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    // Warm rear rim light to separate wings & wheels from back shutter door
    const rearRim = new THREE.DirectionalLight(0xffcb8c, 1.35);
    rearRim.position.set(-5.0, 4.2, -6.5);
    this.scene.add(rearRim);

    this.accentLight = new THREE.PointLight(0xe10600, 20, 18, 1.35);
    this.accentLight.position.set(-3.8, 1.9, -2.5);
    this.scene.add(this.accentLight);

    // Car-colored dramatic wash behind the car (intensifies during the rear-view launch rev!)
    this.rearBackdropLight = new THREE.PointLight(0xe10600, 6, 22, 1.35);
    this.rearBackdropLight.position.set(0, 3.8, 5.4);
    this.scene.add(this.rearBackdropLight);

    this.teamAccentMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xe10600,
        emissive: 0xe10600,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      })
    );

    const floorTex = trackD(createWarehouseFloorTexture());
    const wallTex = trackD(createCorrugatedWallTexture());
    const shutterTex = trackD(createShutterTexture());
    const screenTex = trackD(createTelemetryScreenTexture());

    const steelMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0x1f2631, roughness: 0.55, metalness: 0.7 })
    );
    const darkTrimMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.65, metalness: 0.45 })
    );
    const floorMat = trackD(
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.36, metalness: 0.28 })
    );
    const wallMat = trackD(
      new THREE.MeshStandardMaterial({
        map: wallTex,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        roughness: 0.72,
        metalness: 0.45,
      })
    );
    this.backWallMat = wallMat;
    const ledWhiteMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe8f1ff,
        emissiveIntensity: 2.4,
        roughness: 0.1,
        toneMapped: false,
      })
    );

    // --- 1. WAREHOUSE SHELL (high ceiling so overhead top-down camera is 100% unobstructed!) ---
    const roomW = 26;
    const roomD = 23;
    const roomH = 10.6;

    const floorGeo = trackD(new THREE.PlaneGeometry(roomW, roomD));
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const backWall = new THREE.Mesh(trackD(new THREE.PlaneGeometry(roomW, roomH)), wallMat);
    backWall.position.set(0, roomH / 2, -roomD / 2);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const frontWall = new THREE.Mesh(trackD(new THREE.PlaneGeometry(roomW, roomH)), wallMat);
    frontWall.position.set(0, roomH / 2, roomD / 2);
    frontWall.rotation.y = Math.PI;
    this.scene.add(frontWall);

    const leftWall = new THREE.Mesh(trackD(new THREE.PlaneGeometry(roomD, roomH)), wallMat);
    leftWall.position.set(-roomW / 2, roomH / 2, 0);
    leftWall.rotation.y = Math.PI / 2;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(trackD(new THREE.PlaneGeometry(roomD, roomH)), wallMat);
    rightWall.position.set(roomW / 2, roomH / 2, 0);
    rightWall.rotation.y = -Math.PI / 2;
    this.scene.add(rightWall);

    // Exposed steel roof trusses, ceiling & overhead LED softboxes grouped so top-down orbit never clips
    this.overheadGroup = new THREE.Group();
    this.scene.add(this.overheadGroup);

    const ceiling = new THREE.Mesh(trackD(new THREE.PlaneGeometry(roomW, roomD)), darkTrimMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = roomH;
    this.overheadGroup.add(ceiling);

    // Roll-up Pit Garage Shutter Door centered on back wall
    const shutterMat = trackD(
      new THREE.MeshStandardMaterial({ map: shutterTex, roughness: 0.58, metalness: 0.5 })
    );
    const shutter = new THREE.Mesh(trackD(new THREE.BoxGeometry(9.6, 4.9, 0.14)), shutterMat);
    shutter.position.set(0, 2.45, -roomD / 2 + 0.08);
    this.scene.add(shutter);

    // Shutter side steel frame columns
    const colGeo = trackD(new THREE.BoxGeometry(0.45, roomH, 0.48));
    for (const x of [-5.0, 5.0, -10.8, 10.8]) {
      const col = new THREE.Mesh(colGeo, steelMat);
      col.position.set(x, roomH / 2, -roomD / 2 + 0.24);
      this.scene.add(col);
    }

    // Team-color glowing LED baseboard stripes along walls
    const backLedL = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.2, 0.09, 0.06)), this.teamAccentMat);
    backLedL.position.set(-8.8, 0.85, -roomD / 2 + 0.12);
    this.scene.add(backLedL);
    const backLedR = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.2, 0.09, 0.06)), this.teamAccentMat);
    backLedR.position.set(8.8, 0.85, -roomD / 2 + 0.12);
    this.scene.add(backLedR);

    for (const sx of [-1, 1]) {
      const sideLed = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.06, 0.09, roomD - 1.2)), this.teamAccentMat);
      sideLed.position.set(sx * (roomW / 2 - 0.12), 0.85, 0);
      this.scene.add(sideLed);
    }

    const trussGeo = trackD(new THREE.BoxGeometry(roomW, 0.34, 0.28));
    const softboxFrameGeo = trackD(new THREE.BoxGeometry(6.8, 0.16, 1.05));
    const softboxGlowGeo = trackD(new THREE.PlaneGeometry(6.4, 0.86));
    softboxGlowGeo.rotateX(Math.PI / 2);

    for (const z of [-5.8, 5.8]) {
      const truss = new THREE.Mesh(trussGeo, steelMat);
      truss.position.set(0, roomH - 0.55, z);
      this.overheadGroup.add(truss);

      const box = new THREE.Mesh(softboxFrameGeo, darkTrimMat);
      box.position.set(0, roomH - 1.15, z);
      this.overheadGroup.add(box);

      const glow = new THREE.Mesh(softboxGlowGeo, ledWhiteMat);
      glow.position.set(0, roomH - 1.24, z);
      this.overheadGroup.add(glow);

      // Suspension cables
      const rodGeo = trackD(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6));
      for (const rx of [-2.8, 2.8]) {
        const rod = new THREE.Mesh(rodGeo, steelMat);
        rod.position.set(rx, roomH - 0.85, z);
        this.overheadGroup.add(rod);
      }
    }

    // --- 2. CENTRAL ELEVATED TURNTABLE SHOWROOM PAD ---
    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    const padGeo = trackD(new THREE.CylinderGeometry(3.85, 4.08, 0.13, 48));
    const padMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0x161b23, roughness: 0.62, metalness: 0.22 })
    );
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.065;
    pad.receiveShadow = true;
    this.turntable.add(pad);

    // Brushed outer metallic bezel + team-color LED ring
    const ringGeo = trackD(new THREE.RingGeometry(3.55, 3.84, 56));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.25, metalness: 0.85 })
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.134;
    this.turntable.add(ring);

    const ledRingGeo = trackD(new THREE.TorusGeometry(3.96, 0.038, 10, 64));
    ledRingGeo.rotateX(Math.PI / 2);
    const ledRing = new THREE.Mesh(ledRingGeo, this.teamAccentMat);
    ledRing.position.y = 0.09;
    this.turntable.add(ledRing);

    // Radial car-colored under-floor wash disc visible during launch rev sequence
    const washGeo = trackD(new THREE.CircleGeometry(4.4, 48));
    washGeo.rotateX(-Math.PI / 2);
    this.floorWashMat = trackD(
      new THREE.MeshBasicMaterial({
        color: 0xe10600,
        transparent: true,
        opacity: 0.04,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const floorWash = new THREE.Mesh(washGeo, this.floorWashMat);
    floorWash.position.y = 0.138;
    this.turntable.add(floorWash);

    // Subtle directional wheel stop marks on turntable
    const tickGeo = trackD(new THREE.PlaneGeometry(0.14, 0.6));
    tickGeo.rotateX(-Math.PI / 2);
    const tickMat = trackD(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, tickMat);
      tick.position.set(Math.sin(a) * 3.15, 0.136, Math.cos(a) * 3.15);
      tick.rotation.y = a;
      this.turntable.add(tick);
    }

    // --- 3. MOTORSPORT WAREHOUSE PROPS ---
    // Left Wall: Stacked Spare F1 Tire Rack (Soft, Medium, Hard)
    const rackGroup = new THREE.Group();
    rackGroup.position.set(-7.6, 0, -4.6);
    rackGroup.rotation.y = 0.25;
    this.scene.add(rackGroup);

    const rackPoleGeo = trackD(new THREE.BoxGeometry(0.08, 2.2, 0.08));
    for (const rx of [-1.4, 1.4]) {
      for (const rz of [-0.36, 0.36]) {
        const p = new THREE.Mesh(rackPoleGeo, steelMat);
        p.position.set(rx, 1.1, rz);
        rackGroup.add(p);
      }
    }
    const barGeo = trackD(new THREE.BoxGeometry(2.9, 0.06, 0.06));
    for (const by of [0.35, 1.18, 2.0]) {
      for (const bz of [-0.32, 0.32]) {
        const bar = new THREE.Mesh(barGeo, steelMat);
        bar.position.set(0, by, bz);
        rackGroup.add(bar);
      }
    }

    const spareTireGeo = trackD(new THREE.CylinderGeometry(0.35, 0.35, 0.34, 18));
    spareTireGeo.rotateZ(Math.PI / 2);
    const spareTireMat = trackD(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88 }));
    const stripeGeo = trackD(new THREE.TorusGeometry(0.24, 0.022, 8, 20));
    stripeGeo.rotateY(Math.PI / 2);

    const compColors = [COMPOUND_META.soft.color, COMPOUND_META.medium.color, COMPOUND_META.hard.color];
    const stripeMats = compColors.map((c) =>
      trackD(new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }))
    );

    for (let row = 0; row < 2; row++) {
      const y = row === 0 ? 0.68 : 1.5;
      for (let i = 0; i < 6; i++) {
        const tx = -1.08 + i * 0.43;
        const tire = new THREE.Mesh(spareTireGeo, spareTireMat);
        tire.position.set(tx, y, 0);
        rackGroup.add(tire);
        const s = new THREE.Mesh(stripeGeo, stripeMats[(i + row) % 3]);
        s.position.set(tx + 0.175, y, 0);
        rackGroup.add(s);
      }
    }

    // Right-Rear: Red Rolling Pit Tool Chest + Cabinet
    const chestGroup = new THREE.Group();
    chestGroup.position.set(6.8, 0, -5.2);
    chestGroup.rotation.y = -0.35;
    this.scene.add(chestGroup);

    const chestMat = trackD(new THREE.MeshStandardMaterial({ color: 0xaa1114, roughness: 0.32, metalness: 0.35 }));
    const chestBody = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.1, 1.15, 0.72)), chestMat);
    chestBody.position.y = 0.66;
    chestBody.castShadow = !isSoftwareGl;
    chestBody.receiveShadow = true;
    chestGroup.add(chestBody);

    const chestTop = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.16, 0.08, 0.76)), steelMat);
    chestTop.position.y = 1.26;
    chestGroup.add(chestTop);

    const handleGeo = trackD(new THREE.BoxGeometry(1.85, 0.035, 0.04));
    for (let d = 0; d < 4; d++) {
      const handle = new THREE.Mesh(handleGeo, ringMat);
      handle.position.set(0, 0.28 + d * 0.24, 0.37);
      chestGroup.add(handle);
    }

    // Right Side: Telemetry Pit-Wall Monitor Cart
    const teleGroup = new THREE.Group();
    teleGroup.position.set(5.8, 0, -1.5);
    teleGroup.rotation.y = -0.95;
    this.scene.add(teleGroup);

    const teleBase = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.2, 0.95, 0.56)), darkTrimMat);
    teleBase.position.y = 0.48;
    teleGroup.add(teleBase);

    const screenMat = trackD(
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.75,
        roughness: 0.15,
      })
    );
    const screenFrame = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.48, 0.94, 0.08)), darkTrimMat);
    screenFrame.position.set(0, 1.56, 0);
    teleGroup.add(screenFrame);
    const screenPlane = new THREE.Mesh(trackD(new THREE.PlaneGeometry(1.38, 0.84)), screenMat);
    screenPlane.position.set(0, 1.56, 0.045);
    teleGroup.add(screenPlane);

    const standPost = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.05, 0.06, 0.35, 10)), steelMat);
    standPost.position.set(0, 1.02, 0);
    teleGroup.add(standPost);

    // Subtle safety bollards beside the garage door
    const bollardGeo = trackD(new THREE.CylinderGeometry(0.11, 0.13, 0.92, 12));
    const bollardMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
    for (const bx of [-4.65, 4.65]) {
      const b = new THREE.Mesh(bollardGeo, bollardMat);
      b.position.set(bx, 0.46, -roomD / 2 + 0.9);
      this.scene.add(b);
    }
  }

  public setHeroCar(
    team: TeamLivery,
    compound: TireCompound,
    assets: SharedCarAssets,
    isSoftwareGl: boolean
  ): void {
    // Update warehouse accent LEDs, floor wash, and rim light to match the active team!
    const teamColor = new THREE.Color(team.primary);
    const accentColor = new THREE.Color(team.accent || team.primary);
    // Keep very dark bodies (like Matte Carbon Black) vibrant using their electric accent color for glow!
    const lum = teamColor.r * 0.299 + teamColor.g * 0.587 + teamColor.b * 0.114;
    const glowColor = lum < 0.14 ? accentColor.clone() : teamColor.clone();
    this.currentPrimaryColor.copy(glowColor);
    this.currentAccentColor.copy(accentColor);

    this.teamAccentMat.color.copy(glowColor);
    this.teamAccentMat.emissive.copy(glowColor);
    this.accentLight.color.copy(glowColor);
    this.rearBackdropLight.color.copy(glowColor);
    this.floorWashMat.color.copy(glowColor);
    this.backWallMat.emissive.copy(glowColor);

    const nextSig = buildLiverySignature(team, compound);
    if (this.currentLiverySig === nextSig && this.carRig) {
      return;
    }

    if (this.carRig) {
      this.turntable.remove(this.carRig.root);
      this.carRig.dispose();
      this.carRig = null;
    }

    this.carRig = buildF1CarMesh(team, compound, assets, !isSoftwareGl);
    this.carRig.root.position.set(0, 0.135, 0);
    this.carRig.rainLightMat.emissiveIntensity = 1.6;
    this.turntable.add(this.carRig.root);

    this.currentLiverySig = nextSig;
  }

  public setOverheadVisible(visible: boolean): void {
    this.overheadGroup.visible = visible;
  }

  public setLaunchGlow(intensity: number): void {
    const t = Math.max(0, Math.min(1.35, intensity));
    const col = this.currentPrimaryColor;
    // Rich moody team-colored studio contrast against the dark corrugated garage backdrop
    this.scene.background = new THREE.Color('#0c1016').lerp(col, Math.min(0.28, t * 0.22));
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.scene.background as THREE.Color);
    }
    this.teamAccentMat.emissiveIntensity = 2.0 + t * 3.8;
    this.accentLight.intensity = 16 + t * 28;
    this.rearBackdropLight.intensity = 5 + t * 22;
    this.floorWashMat.opacity = 0.03 + t * 0.09;
    this.backWallMat.emissiveIntensity = t * 0.34;
    this.keyLight.intensity = 2.05 - Math.min(0.7, t * 0.52);
    this.hemiLight.intensity = 0.72 - Math.min(0.3, t * 0.24);
    if (this.carRig) {
      this.carRig.rainLightMat.emissiveIntensity = 1.6 + t * 2.8;
      // Subtle high-RPM chassis vibration right over the diffuser during rev blips
      this.carRig.root.position.y = 0.135 + Math.sin(performance.now() * 0.09) * 0.008 * t;
    }
  }

  public dispose(): void {
    if (this.carRig) {
      this.turntable.remove(this.carRig.root);
      this.carRig.dispose();
      this.carRig = null;
    }
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
