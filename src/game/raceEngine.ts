import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getCircuitById } from './circuits';
import { buildTrackData, computeSlopeAngles, normalizePointForMinimap, TrackData } from './trackMath';
import { buildTrackEnvironment, BuiltTrackScene } from './trackModel';
import { snapShadowLightTarget } from './volumetricSky';
import { computeFrontWingCornerSparks } from './cornerSparks';
import {
  computeReactiveCarShadow,
  computeTrackLightFixtures,
  computeTrackLightProfile,
  selectNearestTrackLights,
  TrackLightFixture,
  TrackLightProfile,
} from './trackLights';
import {
  clampGraphicIntensity,
  DEFAULT_GRAPHIC_INTENSITY,
  getGraphicIntensityProfile,
  GraphicIntensity,
} from './graphicsSettings';
import type { AudioSettings } from './audioSettings';
import { applyGhostHologramStyle, buildF1CarMesh, CarMeshRig, createSharedCarAssets, SharedCarAssets } from './carModel';
import {
  computeGhostDeltaMs,
  GhostRecorder,
  loadGhostForCircuit,
  sampleGhostAtTime,
  saveGhostIfFaster,
  StoredGhostLap,
} from './ghost';
import {
  buildWeatherTimeline,
  evaluateDynamicWeather,
  WeatherKeyframe,
} from './dynamicWeather';
import {
  buildQualifyingAiTimes,
  computeRacingLineProfile,
  createInitialRaceControlState,
  getRacingLineColor,
  QualifyingEntry,
  RaceControlState,
  RacingLinePoint,
  rankQualifyingGrid,
  stepRaceControl,
} from './raceControl';
import { buildSafetyCarMesh, SafetyCarRig } from './raceControlMesh';
import { ReplayFrame, ReplayRecorder, sampleReplayFrame } from './telemetryReplay';
import {
  getEffectiveTrackTempC,
  getTimeOfDayAtmosphere,
  getTimeOfDayPerformance,
  resolveEffectiveTimeOfDay,
  TimeOfDayAtmosphere,
} from './timeOfDay';
import type { TimeOfDay } from './types';
import { GarageShowroom } from './garageScene';
import {
  createCarbonTexture,
  createContactShadowTexture,
  createLeafTexture,
  createRainStreakTexture,
  createSkyCanopyEnvTexture,
  createSprayMistTexture,
  createWetGlowTexture,
  createWheelRimTexture,
} from './textures';
import { disposeLiveryTextureCache } from './liveryTextures';
import {
  CarInput,
  CarState,
  computeAiInput,
  createCarAtGrid,
  formatDelta,
  getDifficultySkillRange,
  resolveCarCollisions,
  stepCarPhysics,
} from './physics';
import { F1AudioEngine } from './audio';
import { PhotoDofPass } from './photoDof';
import {
  buildPhotoCssFilter,
  clampPhotoNumber,
  computeAutoFocusDistance,
  DEFAULT_PHOTO_SETTINGS,
  formatApertureFStop,
  getPhotoFilterDef,
  PhotoPresetId,
  PhotoSettings,
} from './photoMode';
import { applyYearModelToTeam } from './carModelsCatalog';
import { CustomLiveriesMap, resolveTeamLivery } from './livery';
import {
  BASE_PIT_STOP_SEC,
  clampWingLevel,
  DEFAULT_WING_SETUP,
  estimatePitStopDurationSec,
  isTrackInPitBoxTrigger,
  isTrackInPitWindow,
} from './pitStrategy';
import { easeInOutCubic, easeOutCubic, getPreRaceState, PRE_RACE_TIMINGS, PreRacePhase } from './preRace';
import { loadCustomLiveries, loadRecords, saveBestLap } from './storage';
import {
  CameraMode,
  COMPOUND_META,
  GameState,
  HudSnapshot,
  PitPhase,
  RaceConfig,
  SectorFlash,
  StandingEntry,
  TEAMS,
  TireCompound,
} from './types';

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onStateChange: (state: GameState) => void;
  onRecordsChange: (records: ReturnType<typeof loadRecords>) => void;
  onRaceFinished?: (standings: StandingEntry[]) => void;
  onLoadProgress?: (progress: number, label: string) => void;
  onRequestTitleView?: (view: 'menu' | 'garage') => void;
}

const CAMERA_ORDER: CameraMode[] = ['chase', 'tcam', 'cockpit', 'far'];

// Reusable module-scope scratch vectors & colors (zero GC in render loop)
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camLookDesired = new THREE.Vector3();
const _normalPos = new THREE.Vector3();
const _normalLook = new THREE.Vector3();
const _cOvercastTop = new THREE.Color('#2c3d4f');
const _cOvercastHoriz = new THREE.Color('#647687');
const _cOvercastSun = new THREE.Color('#cbd5e1');
const _cFogWet = new THREE.Color('#4a5763');
const _cSunbreak = new THREE.Color('#fde68a');
const _cSunbreakLight = new THREE.Color('#ffefc2');

export class RaceEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private sharedAssets: SharedCarAssets;
  private carbonTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private wheelRimTex: THREE.CanvasTexture;
  private audio = new F1AudioEngine();

  private trackData: TrackData;
  private builtTrack: BuiltTrackScene | null = null;
  private racingLineMesh: THREE.Mesh | null = null;
  private rainPoints: THREE.Points | null = null;
  private rainTex: THREE.CanvasTexture | null = null;
  private tireSprayPoints: THREE.Points | null = null;
  private sprayTex: THREE.CanvasTexture | null = null;
  private sprayVel: Float32Array | null = null;
  private sprayAge: Float32Array | null = null;
  private sprayLife: Float32Array | null = null;
  private sprayCursor = 0;
  private sparkMesh: THREE.InstancedMesh | null = null;
  private sparkPos: Float32Array | null = null;
  private sparkVel: Float32Array | null = null;
  private sparkAge: Float32Array | null = null;
  private sparkLife: Float32Array | null = null;
  private sparkFloorY: Float32Array | null = null;
  private sparkCursor = 0;
  private sparkDummy = new THREE.Object3D();
  private sparkColor = new THREE.Color();
  private cornerSparkAccum: Map<string, number> = new Map();
  private cornerSparkGlowMesh: THREE.Mesh | null = null;
  private cornerSparkGlowTex: THREE.CanvasTexture | null = null;
  private cornerSparkGlowAlpha = 0;
  private wetGlowTex: THREE.CanvasTexture | null = null;
  private wetTailReflections: Map<string, THREE.Mesh> = new Map();
  private weatherTime = 0;
  private rainIntensity = 1.0;
  private sunbreakLevel = 0.0;
  private playerInSpray = 0.0;
  private weatherTimeline: WeatherKeyframe[] = [];
  private currentWetness = 0.0;
  private currentCloudCover = 0.14;
  private currentWeatherLabel = 'Clear';
  private currentForecastLabel = 'Steady';
  private ghostRecorder = new GhostRecorder();
  private activeGhostLap: StoredGhostLap | null = null;
  private ghostRig: CarMeshRig | null = null;
  private ghostDisposeStyle: (() => void) | null = null;
  private ghostEnabled = true;
  private ghostDeltaMs: number | null = null;
  private racingLineProfile: RacingLinePoint[] = [];
  private racingLineColorTick = 0;
  private raceControl: RaceControlState = createInitialRaceControlState();
  private safetyCarRig: SafetyCarRig | null = null;
  private isQualifying = false;
  private qualifyingAiEntries: QualifyingEntry[] = [];
  private qualifyingStandings: QualifyingEntry[] = [];
  private qualifyingPlayerPosition: number | null = null;
  private qualifyingTargetMs: number | null = null;
  private qualifyingGridSlot: number | null = null;
  private replayRecorder = new ReplayRecorder();
  private replayActive = false;
  private replayCameraMode: 'chase' | 'orbit' = 'chase';
  private replayOrbitAngle = 0;
  private exhaustState: Map<
    string,
    { prevGear: number; prevThrottle: number; throttle: number; popTimer: number; popIntensity: number; heat: number }
  > = new Map();
  private nightLightsGroup: THREE.Group | null = null;
  private trackLightFixtures: TrackLightFixture[] = [];
  private trackLightDynamicLights: THREE.PointLight[] = [];
  private trackLightLampMat: THREE.MeshBasicMaterial | null = null;
  private trackLightConeMat: THREE.ShaderMaterial | null = null;
  private trackLightPoolMat: THREE.MeshBasicMaterial | null = null;
  private trackLightStripMat: THREE.MeshBasicMaterial | null = null;
  private trackLightConesMesh: THREE.InstancedMesh | null = null;
  private trackLightPoolsMesh: THREE.InstancedMesh | null = null;
  private trackLightStripsMesh: THREE.InstancedMesh | null = null;
  private trackLightConeTex: THREE.CanvasTexture | null = null;
  private trackLightPoolTex: THREE.CanvasTexture | null = null;
  private trackLightLedTex: THREE.CanvasTexture | null = null;
  private currentTrackLightProfile: TrackLightProfile = computeTrackLightProfile({
    timeOfDay: 'morning',
    isNight: false,
    weather: 'dry',
  });
  private currentActiveSunPos: [number, number, number] = [160, 140, 80];

  private config: RaceConfig;
  private customLiveries: CustomLiveriesMap = loadCustomLiveries();
  private storyGaragePreview = false;
  private gameState: GameState = 'title';
  private titleView: 'menu' | 'garage' = 'menu';
  private garageShowroom: GarageShowroom | null = null;
  private garageYaw = 0.72;
  private garagePitch = 0.28;
  private garageZoom = 1.0;
  private garageTargetYaw = 0.72;
  private garageTargetPitch = 0.28;
  private garageTargetZoom = 1.0;
  private garageVelYaw = 0;
  private garageVelPitch = 0;
  private garageDragging = false;
  private garageDragPointerId: number | null = null;
  private garageActivePointers: Map<number, { x: number; y: number }> = new Map();
  private garageLastPinchDist: number | null = null;
  private garageLastX = 0;
  private garageLastY = 0;
  private garageIdleTimer = 0;
  private garageAutoSpin = false;
  private titleCamTransition: {
    kind: 'menu-exit' | 'menu-enter' | 'garage-enter' | 'garage-exit' | 'garage-race-exit' | 'garage-preset';
    startMs: number;
    durationMs: number;
    startYaw: number;
    startPitch: number;
    startZoom: number;
  } | null = null;
  private envMapTex: THREE.Texture | null = null;
  private dynamicEnvTex: THREE.Texture | null = null;
  private lastEnvKey = '';
  private leafMesh: THREE.InstancedMesh | null = null;
  private leafTex: THREE.CanvasTexture | null = null;
  private leafPos: Float32Array | null = null;
  private leafVel: Float32Array | null = null;
  private leafRot: Float32Array | null = null;
  private leafDummy = new THREE.Object3D();
  private cars: CarState[] = [];
  private carRigs: Map<string, CarMeshRig> = new Map();

  // Camera state
  private cameraMode: CameraMode = 'chase';
  private currentCamPos = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3();
  private camInitialized = false;
  private camTrauma = 0;
  private lastPlayerGear = 1;
  private showcaseAngle = 0;

  // Timing & Countdown
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private lastHudPush = 0;
  private raceElapsedMs = 0;
  private countdownTimer = 0;
  private countdownStage = -2; // 0..5 lights, -1 GO!, -2 active racing
  private preRaceActive = false;
  private preRaceElapsed = 0;
  private preRacePhase: PreRacePhase = 'none';
  private countdownNumber: 3 | 2 | 1 | null = null;
  private lastPreRaceBeepPhase: PreRacePhase = 'none';
  private sectorFlash: SectorFlash | null = null;
  private isNewRecord = false;
  private finishReason: 'finished' | 'aborted' | null = null;
  private firstFrameReported = false;
  private records = loadRecords();

  // Mid-race pit stop strategy state
  private pitOpen = false;
  private pitPhase: PitPhase = 'none';
  private pitElapsedSec = 0;
  private pitDurationSec = BASE_PIT_STOP_SEC;
  private pitStops = 0;
  private lastPitStopSec: number | null = null;
  private lastPitCompound: TireCompound | null = null;
  private pitReleasedTimer = 0;
  private boxQueued = false;
  private pitSelectedCompound: TireCompound = 'soft';
  private pitQueuedFrontWing = DEFAULT_WING_SETUP.frontWing;
  private pitQueuedRearWing = DEFAULT_WING_SETUP.rearWing;

  // Input state
  private keys = new Set<string>();
  private touchInput: CarInput = { throttle: 0, brake: 0, steer: 0, drs: false, ers: false };
  private keyDownBound: (e: KeyboardEvent) => void;
  private keyUpBound: (e: KeyboardEvent) => void;
  private resizeBound: () => void;
  private blurBound: () => void;
  private visibilityBound: () => void;
  private contextLostBound: (e: Event) => void;
  private pointerDownBound: (e: PointerEvent) => void;
  private pointerMoveBound: (e: PointerEvent) => void;
  private pointerUpBound: () => void;
  private wheelBound: (e: WheelEvent) => void;

  // Photo Mode state
  private photoDofPass: PhotoDofPass | null = null;
  private photoReturnState: 'playing' | 'paused' = 'playing';
  private photoSettings: PhotoSettings = { ...DEFAULT_PHOTO_SETTINGS };
  private photoPos = new THREE.Vector3();
  private photoYaw = 0;
  private photoPitch = 0;
  private photoOrbitYaw = Math.PI;
  private photoOrbitPitch = 0.22;
  private photoOrbitDist = 7.8;
  private photoDragging = false;
  private photoLastX = 0;
  private photoLastY = 0;
  private photoActivePointers = new Map<number, { x: number; y: number }>();
  private photoLastPinchDist: number | null = null;
  private photoForwardVec = new THREE.Vector3();
  private photoRightVec = new THREE.Vector3();
  private photoUpVec = new THREE.Vector3(0, 1, 0);
  private photoLookTarget = new THREE.Vector3();
  private shadowTargetOut = new THREE.Vector3();
  private shadowLightOut = new THREE.Vector3();
  private shadowSunDir = new THREE.Vector3();
  private graphicIntensity: GraphicIntensity = DEFAULT_GRAPHIC_INTENSITY;
  private gpuMaxAniso = 4;
  private shadowFrameCounter = 0;
  private baseLeafCount = 0;
  private baseRainCount = 0;

  constructor(container: HTMLElement, initialConfig: RaceConfig, callbacks: EngineCallbacks) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    const isTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.graphicIntensity = clampGraphicIntensity(
      initialConfig.graphicIntensity ?? DEFAULT_GRAPHIC_INTENSITY
    );
    const gi = getGraphicIntensityProfile(this.graphicIntensity);
    this.gpuMaxAniso = Math.min(this.renderer.capabilities.getMaxAnisotropy(), isTouch ? 8 : 16);
    this.maxAniso = Math.max(1, Math.min(this.gpuMaxAniso, gi.maxAnisotropy));
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, gi.maxPixelRatio)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = gi.useSoftShadow ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.userSelect = 'none';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);
    callbacks.onLoadProgress?.(18, 'Initializing WebGL renderer');

    this.scene = new THREE.Scene();

    // Studio PBR reflections via RoomEnvironment so metallic clearcoat liveries glow crisply
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTex;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 2800);

    // 3-point outdoor warm/cool lighting rig
    this.sunLight = new THREE.DirectionalLight(0xffe6b8, 2.5);
    this.sunLight.position.set(160, 140, 80);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      const giInit = getGraphicIntensityProfile(this.graphicIntensity);
      this.sunLight.shadow.mapSize.set(giInit.shadowMapSize, giInit.shadowMapSize);
      this.sunLight.shadow.radius = giInit.shadowRadius;
      this.sunLight.shadow.camera.near = 18;
      this.sunLight.shadow.camera.far = 360;
      const d = giInit.shadowFrustumHalf;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0003;
      this.sunLight.shadow.normalBias = 0.032;
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x4b5563, 0.95);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0xc7d2fe, 0.65);
    this.rimLight.position.set(-140, 80, -140);
    this.scene.add(this.rimLight);
    callbacks.onLoadProgress?.(38, 'Calibrating studio reflections');

    this.carbonTex = createCarbonTexture(this.maxAniso);
    this.shadowTex = createContactShadowTexture();
    this.wheelRimTex = createWheelRimTexture();
    this.sharedAssets = createSharedCarAssets(this.carbonTex, this.shadowTex, this.wheelRimTex);
    this.sharedAssets.maxAnisotropy = this.maxAniso;
    callbacks.onLoadProgress?.(58, 'Preparing chassis & tire shaders');

    this.trackData = buildTrackData(getCircuitById(this.config.circuitId));
    this.rebuildWorld();
    callbacks.onLoadProgress?.(82, 'Building circuit & starting grid');

    // Event bindings
    this.keyDownBound = (e) => this.handleKeyDown(e);
    this.keyUpBound = (e) => this.handleKeyUp(e);
    this.resizeBound = () => this.handleResize();
    this.blurBound = () => this.keys.clear();
    this.visibilityBound = () => {
      if (document.hidden) this.keys.clear();
    };
    this.contextLostBound = (e) => {
      e.preventDefault();
    };
    this.pointerDownBound = (e: PointerEvent) => {
      if (this.gameState === 'photo') {
        this.photoActivePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.photoActivePointers.size === 1) {
          this.photoDragging = true;
          this.photoLastX = e.clientX;
          this.photoLastY = e.clientY;
          this.photoLastPinchDist = null;
        } else if (this.photoActivePointers.size === 2) {
          const pts = Array.from(this.photoActivePointers.values());
          this.photoLastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        }
        return;
      }
      if (this.gameState !== 'title' || this.titleView !== 'garage') return;
      if (this.titleCamTransition?.kind === 'garage-enter') {
        const raw = Math.min(
          1,
          Math.max(0, (performance.now() - this.titleCamTransition.startMs) / this.titleCamTransition.durationMs)
        );
        const ease = 1 - Math.pow(1 - raw, 3);
        const settledYaw =
          this.titleCamTransition.startYaw + (this.garageTargetYaw - this.titleCamTransition.startYaw) * ease;
        this.garageYaw = settledYaw;
        this.garageTargetYaw = settledYaw;
        this.titleCamTransition = null;
      }
      this.garageActivePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors on synthetic events
      }
      if (this.garageActivePointers.size === 1) {
        this.garageDragging = true;
        this.garageDragPointerId = e.pointerId;
        this.garageLastX = e.clientX;
        this.garageLastY = e.clientY;
        this.garageVelYaw = 0;
        this.garageVelPitch = 0;
        this.renderer.domElement.style.cursor = 'grabbing';
      } else if (this.garageActivePointers.size === 2) {
        const pts = Array.from(this.garageActivePointers.values());
        this.garageLastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
      this.garageIdleTimer = 0;
    };
    this.pointerMoveBound = (e: PointerEvent) => {
      if (this.gameState === 'photo') {
        if (this.photoActivePointers.has(e.pointerId)) {
          this.photoActivePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        if (this.photoActivePointers.size === 2 && this.photoLastPinchDist !== null) {
          const pts = Array.from(this.photoActivePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const delta = this.photoLastPinchDist - dist;
          this.photoLastPinchDist = dist;
          if (this.photoSettings.camMode === 'orbit') {
            this.photoOrbitDist = clampPhotoNumber(this.photoOrbitDist + delta * 0.045, 2.5, 50);
          } else {
            this.movePhotoRelative(0, 0, -delta * 0.04);
          }
          return;
        }
        if (!this.photoDragging) return;
        const dx = e.clientX - this.photoLastX;
        const dy = e.clientY - this.photoLastY;
        this.photoLastX = e.clientX;
        this.photoLastY = e.clientY;
        if (this.photoSettings.camMode === 'orbit') {
          this.photoOrbitYaw -= dx * 0.0068;
          this.photoOrbitPitch = clampPhotoNumber(this.photoOrbitPitch + dy * 0.0055, 0.03, 1.38);
        } else {
          this.photoYaw -= dx * 0.0046;
          this.photoPitch = clampPhotoNumber(this.photoPitch - dy * 0.0046, -1.35, 1.35);
        }
        return;
      }
      if (this.gameState !== 'title' || this.titleView !== 'garage') return;
      if (this.garageActivePointers.has(e.pointerId)) {
        this.garageActivePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (this.garageActivePointers.size === 2 && this.garageLastPinchDist !== null) {
        const pts = Array.from(this.garageActivePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const delta = this.garageLastPinchDist - dist;
        this.garageLastPinchDist = dist;
        this.garageTargetZoom = Math.max(0.62, Math.min(1.38, this.garageTargetZoom + delta * 0.0032));
        this.garageIdleTimer = 0;
        return;
      }
      if (!this.garageDragging || this.garageDragPointerId !== e.pointerId) return;
      const dx = e.clientX - this.garageLastX;
      const dy = e.clientY - this.garageLastY;
      this.garageLastX = e.clientX;
      this.garageLastY = e.clientY;
      const dYaw = -dx * 0.0092;
      const dPitch = dy * 0.0065;
      this.garageTargetYaw += dYaw;
      this.garageTargetPitch = Math.max(0.06, Math.min(1.46, this.garageTargetPitch + dPitch));
      this.garageVelYaw = dYaw * 0.65;
      this.garageVelPitch = dPitch * 0.45;
      this.garageIdleTimer = 0;
    };
    this.pointerUpBound = (e?: PointerEvent) => {
      if (e) {
        this.garageActivePointers.delete(e.pointerId);
        this.photoActivePointers.delete(e.pointerId);
        try {
          if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
            this.renderer.domElement.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release failures
        }
      } else {
        this.garageActivePointers.clear();
        this.photoActivePointers.clear();
      }
      if (this.garageActivePointers.size < 2) {
        this.garageLastPinchDist = null;
      }
      if (this.garageActivePointers.size === 0 || (e && this.garageDragPointerId === e.pointerId)) {
        this.garageDragging = false;
        this.garageDragPointerId = null;
        if (this.gameState === 'title' && this.titleView === 'garage') {
          this.renderer.domElement.style.cursor = 'grab';
        }
      }
      if (this.photoActivePointers.size < 2) {
        this.photoLastPinchDist = null;
      }
      if (this.photoActivePointers.size === 0) {
        this.photoDragging = false;
      }
    };
    this.wheelBound = (e: WheelEvent) => {
      if (this.gameState === 'title' && this.titleView === 'garage') {
        e.preventDefault();
        this.garageTargetZoom = Math.max(0.62, Math.min(1.38, this.garageTargetZoom + e.deltaY * 0.0009));
        this.garageIdleTimer = 0;
        return;
      }
      if (this.gameState !== 'photo') return;
      e.preventDefault();
      if (this.photoSettings.camMode === 'orbit') {
        this.photoOrbitDist = clampPhotoNumber(this.photoOrbitDist + e.deltaY * 0.012, 2.5, 50);
      } else {
        this.movePhotoRelative(0, 0, -e.deltaY * 0.015);
      }
    };

    window.addEventListener('keydown', this.keyDownBound, { passive: false });
    window.addEventListener('keyup', this.keyUpBound);
    window.addEventListener('resize', this.resizeBound);
    window.addEventListener('blur', this.blurBound);
    document.addEventListener('visibilitychange', this.visibilityBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostBound);
    this.renderer.domElement.addEventListener('pointerdown', this.pointerDownBound);
    this.renderer.domElement.addEventListener('wheel', this.wheelBound, { passive: false });
    window.addEventListener('pointermove', this.pointerMoveBound);
    window.addEventListener('pointerup', this.pointerUpBound);
    window.addEventListener('pointercancel', this.pointerUpBound);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    callbacks.onLoadProgress?.(94, 'Warming up shaders');

    this.pushHud(true);
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  public setConfig(next: Partial<RaceConfig>): void {
    const prevCircuit = this.config.circuitId;
    const prevWeather = this.config.weather;
    const prevTeam = this.config.teamId;
    const prevModelId = this.config.modelId;
    const prevMode = this.config.mode;
    const prevCompound = this.config.compound;
    const prevAssists = this.config.assists;
    const prevStoryEp = this.config.story?.episodeNumber ?? null;
    const prevAtmo = this.config.story?.atmosphere ?? 'day';
    const prevNeon = this.config.story?.neonTheme ?? null;
    const prevBiomeNight = Boolean(getCircuitById(prevCircuit).biome.isNight);
    const prevTod = resolveEffectiveTimeOfDay(this.config.timeOfDay, prevBiomeNight, prevAtmo);
    const prevIsNight = prevTod === 'night';

    this.config = { ...this.config, ...next };
    this.audio.setTeamProfile(this.config.teamId);

    const nextAtmo = this.config.story?.atmosphere ?? 'day';
    const nextNeon = this.config.story?.neonTheme ?? null;
    const nextBiomeNight = Boolean(getCircuitById(this.config.circuitId).biome.isNight);
    const nextTod = resolveEffectiveTimeOfDay(this.config.timeOfDay, nextBiomeNight, nextAtmo);
    const nextIsNight = nextTod === 'night';
    const needTrackRebuild =
      prevCircuit !== this.config.circuitId ||
      prevWeather !== this.config.weather ||
      prevAtmo !== nextAtmo ||
      prevNeon !== nextNeon ||
      prevIsNight !== nextIsNight;
    const needCarsRebuild =
      needTrackRebuild ||
      prevTeam !== this.config.teamId ||
      prevModelId !== this.config.modelId ||
      prevMode !== this.config.mode ||
      prevCompound !== this.config.compound ||
      prevStoryEp !== (this.config.story?.episodeNumber ?? null);

    if (needTrackRebuild) {
      this.trackData = buildTrackData(getCircuitById(this.config.circuitId));
      this.rebuildWorld();
      this.camInitialized = false;
    } else if (needCarsRebuild) {
      this.rebuildCars();
      this.camInitialized = false;
    } else if (prevAssists !== this.config.assists || next.racingLine !== undefined) {
      this.updateRacingLineVisibility();
    } else if (prevTod !== nextTod) {
      this.applyAtmosphereMood(this.gameState === 'title');
    }

    if (next.graphicIntensity !== undefined) {
      const nextGi = clampGraphicIntensity(next.graphicIntensity);
      if (nextGi !== this.graphicIntensity) {
        this.applyGraphicIntensity(nextGi);
      }
    }

    if (
      this.garageShowroom &&
      (prevTeam !== this.config.teamId ||
        prevModelId !== this.config.modelId ||
        prevCompound !== this.config.compound)
    ) {
      const team = this.getResolvedPlayerTeam();
      this.garageShowroom.setHeroCar(team, this.config.compound, this.sharedAssets, this.isSoftwareGl);
      this.renderer.shadowMap.needsUpdate = true;
      if (this.gameState === 'title' && this.titleView === 'garage') {
        this.renderGarageFrame();
      }
    }

    this.pushHud(true);
  }

  private getResolvedPlayerTeam() {
    if (this.storyGaragePreview && this.gameState === 'title' && this.titleView === 'garage') {
      return TEAMS.find((t) => t.id === 'valkyrie') ?? TEAMS[0];
    }
    const base = TEAMS.find((t) => t.id === this.config.teamId) ?? TEAMS[0];
    const modeled = applyYearModelToTeam(base, this.config.modelId);
    return resolveTeamLivery(modeled, this.customLiveries[base.id]);
  }

  public setStoryGaragePreview(active: boolean): void {
    if (this.storyGaragePreview === active) return;
    this.storyGaragePreview = active;
    if (this.garageShowroom) {
      const team = this.getResolvedPlayerTeam();
      this.garageShowroom.setHeroCar(team, this.config.compound, this.sharedAssets, this.isSoftwareGl);
      this.renderer.shadowMap.needsUpdate = true;
      if (this.gameState === 'title' && this.titleView === 'garage') {
        this.renderGarageFrame();
      }
    }
  }

  public setCustomLiveries(map: CustomLiveriesMap): void {
    this.customLiveries = { ...map };
    if (this.garageShowroom) {
      const team = this.getResolvedPlayerTeam();
      this.garageShowroom.setHeroCar(team, this.config.compound, this.sharedAssets, this.isSoftwareGl);
      this.renderer.shadowMap.needsUpdate = true;
      if (this.gameState === 'title' && this.titleView === 'garage') {
        this.renderGarageFrame();
      }
    }
    if (this.gameState === 'title' || this.gameState === 'playing') {
      this.rebuildCars();
    }
    this.pushHud(true);
  }

  public beginTitleCameraExit(target: 'menu' | 'garage' | 'race'): void {
    this.garageDragging = false;
    if (target === 'race') {
      this.audio.setTeamProfile(this.config.teamId);
      this.audio.playLaunchRevSequence();
    } else {
      this.audio.playTransitionWhoosh(false);
    }
    this.titleCamTransition = {
      kind:
        target === 'garage'
          ? 'menu-exit'
          : target === 'race'
            ? 'garage-race-exit'
            : 'garage-exit',
      startMs: performance.now(),
      durationMs: target === 'garage' ? 420 : target === 'race' ? 1580 : 340,
      startYaw: this.garageYaw,
      startPitch: this.garagePitch,
      startZoom: this.garageZoom,
    };
  }

  public playMenuArrivalCamera(): void {
    if (this.gameState !== 'title' || this.titleView !== 'menu') return;
    this.titleCamTransition = {
      kind: 'menu-enter',
      startMs: performance.now(),
      durationMs: 920,
      startYaw: 0,
      startPitch: 0,
      startZoom: 1,
    };
  }

  public setGarageCameraPreset(preset: 'hero' | 'front' | 'side' | 'rear' | 'top'): void {
    this.titleCamTransition = null;
    this.garageVelYaw = 0;
    this.garageVelPitch = 0;
    this.garageIdleTimer = 0;
    this.garageShowroom?.setLaunchGlow(0);
    if (preset === 'hero') {
      this.garageTargetYaw = 0.72;
      this.garageTargetPitch = 0.28;
      this.garageTargetZoom = 1.0;
    } else if (preset === 'front') {
      this.garageTargetYaw = 0.0;
      this.garageTargetPitch = 0.18;
      this.garageTargetZoom = 0.88;
    } else if (preset === 'side') {
      this.garageTargetYaw = Math.PI * 0.5;
      this.garageTargetPitch = 0.15;
      this.garageTargetZoom = 0.96;
    } else if (preset === 'rear') {
      this.garageTargetYaw = Math.PI;
      this.garageTargetPitch = 0.06;
      this.garageTargetZoom = 0.74;
    } else {
      // Crisp unobstructed overhead top-down showcase framing the full car wings-to-wings
      this.garageTargetYaw = 0.0;
      this.garageTargetPitch = 1.46;
      this.garageTargetZoom = 1.46;
    }
    this.titleCamTransition = {
      kind: 'garage-preset',
      startMs: performance.now(),
      durationMs: 360,
      startYaw: this.garageYaw,
      startPitch: this.garagePitch,
      startZoom: this.garageZoom,
    };
    if (this.gameState === 'title' && this.titleView === 'garage') {
      this.renderGarageFrame();
    }
  }

  public setGarageAutoSpin(enabled: boolean): void {
    this.garageAutoSpin = enabled;
    this.garageIdleTimer = enabled ? 5.0 : 0;
  }

  public setTitleView(view: 'menu' | 'garage'): void {
    this.titleView = view;
    this.garageDragging = false;
    this.garageDragPointerId = null;
    this.garageActivePointers.clear();
    if (view === 'garage') {
      if (!this.garageShowroom) {
        this.garageShowroom = new GarageShowroom(this.envMapTex, this.isSoftwareGl);
      }
      const giGarage = getGraphicIntensityProfile(this.graphicIntensity);
      this.garageShowroom.setShadowQuality(
        giGarage.garageShadowMapSize,
        giGarage.shadowRadius,
        this.isSoftwareGl
      );
      this.renderer.shadowMap.needsUpdate = true;
      const team = this.getResolvedPlayerTeam();
      this.garageShowroom.setHeroCar(team, this.config.compound, this.sharedAssets, this.isSoftwareGl);
      this.garageShowroom.setLaunchGlow(0);
      this.garageYaw = 0.56;
      this.garageTargetYaw = 0.56;
      this.garagePitch = 0.24;
      this.garageTargetPitch = 0.24;
      this.garageZoom = 0.96;
      this.garageTargetZoom = 0.96;
      this.garageVelYaw = 0;
      this.garageVelPitch = 0;
      this.garageIdleTimer = 0;
      this.renderer.domElement.style.cursor = 'grab';
      this.titleCamTransition = {
        kind: 'garage-enter',
        startMs: performance.now(),
        durationMs: 820,
        startYaw: -0.22,
        startPitch: 0.24,
        startZoom: 1.0,
      };
      this.renderGarageFrame();
    } else {
      this.renderer.domElement.style.cursor = 'default';
      this.camInitialized = false;
      this.titleCamTransition = {
        kind: 'menu-enter',
        startMs: performance.now(),
        durationMs: 680,
        startYaw: 0,
        startPitch: 0,
        startZoom: 1,
      };
      this.applyAtmosphereMood(true);
      this.updateCamera(0.016, true);
    }
  }

  private renderGarageFrame(): void {
    if (!this.garageShowroom) return;
    const isPortrait = this.camera.aspect < 0.9;
    const isShortLandscape = window.innerHeight <= 520 && window.innerWidth > window.innerHeight;
    let baseRadius = (isPortrait ? 8.8 : isShortLandscape ? 7.75 : 6.4) * this.garageZoom;
    let targetY = isPortrait ? -0.4 : isShortLandscape ? 0.1 : 0.14;
    let targetFov = isPortrait ? 64 : isShortLandscape ? 50 : 44;
    let yaw = this.garageYaw;
    let pitch = this.garagePitch;
    let shakeX = 0;
    let shakeY = 0;
    let overrideCamPos: { x: number; y: number; z: number } | null = null;

    const tr = this.titleCamTransition;
    if (tr && (tr.kind === 'garage-enter' || tr.kind === 'garage-exit' || tr.kind === 'garage-race-exit' || tr.kind === 'garage-preset')) {
      const elapsedSec = (performance.now() - tr.startMs) / 1000;
      const raw = Math.min(1, Math.max(0, (performance.now() - tr.startMs) / tr.durationMs));
      if (tr.kind === 'garage-preset') {
        const ease = 1 - Math.pow(1 - raw, 3);
        const dYaw = Math.atan2(Math.sin(this.garageTargetYaw - tr.startYaw), Math.cos(this.garageTargetYaw - tr.startYaw));
        yaw = tr.startYaw + dYaw * ease;
        pitch = tr.startPitch + (this.garageTargetPitch - tr.startPitch) * ease;
        const z = tr.startZoom + (this.garageTargetZoom - tr.startZoom) * ease;
        this.garageYaw = yaw;
        this.garagePitch = pitch;
        this.garageZoom = z;
        baseRadius = (isPortrait ? 8.8 : isShortLandscape ? 6.1 : 6.4) * z;
        this.garageShowroom.setLaunchGlow(0);
        if (raw >= 1) this.titleCamTransition = null;
      } else if (tr.kind === 'garage-enter') {
        const ease = 1 - Math.pow(1 - raw, 3);
        const radiusScale = isPortrait ? 1.14 : 1.32;
        yaw = tr.startYaw + (this.garageTargetYaw - tr.startYaw) * ease;
        this.garageYaw = yaw;
        baseRadius = baseRadius * (radiusScale + (1 - radiusScale) * ease);
        targetFov = targetFov + 8 * (1 - ease);
        this.garageShowroom.setLaunchGlow(0);
        if (raw >= 1) this.titleCamTransition = null;
      } else if (tr.kind === 'garage-race-exit') {
        // Smoothly sweep directly behind the car (matching low rear diffuser & wing photo),
        // pulse the garage lighting in the car's livery color, and shake slightly with each rev blip!
        const sweepT = Math.min(1, elapsedSec / 0.48);
        const ease = 1 - Math.pow(1 - sweepT, 3);
        const deltaYaw = Math.atan2(Math.sin(Math.PI - tr.startYaw), Math.cos(Math.PI - tr.startYaw));
        yaw = tr.startYaw + deltaYaw * ease;
        pitch = tr.startPitch + (0.065 - tr.startPitch) * ease;

        const targetRearRadius = isPortrait ? 5.15 : isShortLandscape ? 4.05 : 4.25;
        const startR = (isPortrait ? 8.8 : isShortLandscape ? 6.1 : 6.4) * tr.startZoom;
        const pushIn = elapsedSec > 0.85 ? Math.min(1, (elapsedSec - 0.85) / 0.72) : 0;
        baseRadius = startR + (targetRearRadius - startR) * ease - pushIn * 0.42;

        const targetRearY = 0.48;
        targetY = targetY + (targetRearY - targetY) * ease;
        targetFov = targetFov + ((isPortrait ? 50 : 39) - targetFov) * ease - pushIn * 3.0;

        // 3 rev-synced light & camera shake pulses matching playLaunchRevSequence()
        const pulse = (t: number, a: number, peak: number, b: number) => {
          if (t < a || t > b) return 0;
          if (t < peak) return (t - a) / Math.max(0.01, peak - a);
          return Math.max(0, 1 - (t - peak) / Math.max(0.01, b - peak));
        };
        const revGlow = Math.max(
          0.35 * Math.min(1, elapsedSec / 0.14),
          pulse(elapsedSec, 0.04, 0.16, 0.40) * 1.0,
          pulse(elapsedSec, 0.42, 0.56, 0.80) * 1.18,
          elapsedSec >= 0.82 ? Math.min(1.32, 0.72 + (elapsedSec - 0.82) * 1.2) : 0
        );
        this.garageShowroom.setLaunchGlow(revGlow);
        const vibAmp = 0.014 * revGlow;
        shakeX = Math.sin(elapsedSec * 72) * vibAmp;
        shakeY = Math.cos(elapsedSec * 89) * vibAmp * 0.75;

        const cosP = Math.cos(pitch);
        overrideCamPos = {
          x: Math.sin(yaw) * cosP * baseRadius + shakeX,
          y: Math.max(0.72, Math.min(9.8, (isPortrait ? 0.82 : 0.78) * ease + (targetY + Math.sin(pitch) * startR) * (1 - ease))) + shakeY,
          z: Math.cos(yaw) * cosP * baseRadius,
        };
      } else {
        const ease = raw * raw * raw;
        baseRadius = baseRadius * (1 - 0.18 * ease);
        targetFov = targetFov - 6 * ease;
        this.garageShowroom.setLaunchGlow(0);
      }
    } else {
      this.garageShowroom.setLaunchGlow(0);
    }

    // Smooth top-down showcase pull-back so the full car (front wing to rear wing) clears the bottom studio dock
    const topBlend = overrideCamPos ? 0 : Math.max(0, Math.min(1, (pitch - 1.0) / 0.46));
    if (topBlend > 0) {
      const topExtraRadius = isPortrait ? -2.3 : isShortLandscape ? 3.2 : 2.5;
      baseRadius += topExtraRadius * topBlend;
      const topFov = isPortrait ? 66 : isShortLandscape ? 54 : 48;
      targetFov = targetFov + (topFov - targetFov) * topBlend;
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    const cosP = Math.cos(pitch);
    const lookZ = !overrideCamPos ? (isPortrait ? 2.15 : isShortLandscape ? 1.6 : 1.12) * topBlend : 0;
    const rawCamX = overrideCamPos ? overrideCamPos.x : Math.sin(yaw) * cosP * baseRadius;
    const rawCamZ = overrideCamPos ? overrideCamPos.z : Math.cos(yaw) * cosP * baseRadius + lookZ;
    // Keep camera inside the open garage bay walls and well clear of side desks & tire racks
    const camX = Math.max(-5.9, Math.min(5.9, rawCamX));
    const camZ = Math.max(-6.9, Math.min(7.2, rawCamZ));
    const camY = overrideCamPos
      ? overrideCamPos.y
      : Math.max(0.65, Math.min(13.8, targetY + Math.sin(pitch) * baseRadius));

    // Automatically hide ceiling, trusses & overhead lightbox whenever the camera looks down from above
    this.garageShowroom.setOverheadVisible(camY < 4.2);

    // Keep the car centered squarely in the middle of the garage bay
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(0, targetY, lookZ);
    this.renderer.render(this.garageShowroom.scene, this.camera);
  }

  public startRace(fromUserGesture = true, skipIntro = false): void {
    this.titleCamTransition = null;
    this.garageShowroom?.setLaunchGlow(0);
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.audio.setTeamProfile(this.config.teamId);
    this.audio.setMusicMode('playing');
    this.keys.clear();
    this.isNewRecord = false;
    this.finishReason = null;
    this.sectorFlash = null;
    this.raceElapsedMs = 0;
    this.camTrauma = 0;
    this.lastPlayerGear = 1;

    // Reset pit stop strategy state
    this.pitOpen = false;
    this.pitPhase = 'none';
    this.pitElapsedSec = 0;
    this.pitDurationSec = BASE_PIT_STOP_SEC;
    this.pitStops = 0;
    this.lastPitStopSec = null;
    this.lastPitCompound = null;
    this.pitReleasedTimer = 0;
    this.boxQueued = false;
    this.pitSelectedCompound = this.config.compound;
    this.pitQueuedFrontWing = DEFAULT_WING_SETUP.frontWing;
    this.pitQueuedRearWing = DEFAULT_WING_SETUP.rearWing;

    this.rebuildCars();
    this.updateRacingLineVisibility();

    // Reset race control, safety car & replay recorder
    this.raceControl = createInitialRaceControlState();
    this.replayRecorder.reset();
    this.replayActive = false;
    if (this.safetyCarRig) {
      this.safetyCarRig.root.visible = false;
    }

    // One-Shot Qualifying setup
    this.isQualifying = Boolean(this.config.qualifyingMode && this.config.mode !== 'timetrial');
    this.qualifyingStandings = [];
    this.qualifyingPlayerPosition = null;
    this.qualifyingGridSlot = null;
    if (this.isQualifying) {
      const [minSkill, maxSkill] = getDifficultySkillRange(this.config.difficulty);
      const otherTeams = TEAMS.filter((t) => t.id !== this.config.teamId).slice(0, 7);
      this.qualifyingAiEntries = buildQualifyingAiTimes(
        this.trackData.totalLength,
        this.config.difficulty,
        otherTeams.map((t, i) => ({
          id: `q_ai_${i}`,
          name: t.driverName,
          surname: t.driverName.split(' ').slice(-1)[0] ?? t.driverName,
          code: t.driverCode,
          teamCode: t.code,
          color: t.primary,
          compound: 'soft',
          aiSkill: maxSkill - (i / Math.max(1, otherTeams.length - 1)) * (maxSkill - minSkill),
        }))
      );
      this.qualifyingTargetMs = this.qualifyingAiEntries[0]?.lapTimeMs ?? null;
    } else {
      this.qualifyingAiEntries = [];
      this.qualifyingTargetMs = null;
    }

    // Initialize dynamic weather timeline (always static in Time Trial & Qualifying for fair laps!)
    const dynamicEnabled = this.config.mode !== 'timetrial' && !this.isQualifying && Boolean(this.config.dynamicWeather);
    const seed = this.config.circuitId.charCodeAt(0) * 31 + this.config.laps * 7 + Math.floor(Date.now() / 60000);
    this.weatherTimeline = buildWeatherTimeline(this.config.weather, seed, dynamicEnabled);
    const initW = evaluateDynamicWeather(this.weatherTimeline, 0);
    this.currentWetness = initW.wetness;
    this.currentCloudCover = initW.cloudCover;
    this.currentWeatherLabel = initW.weatherLabel;
    this.currentForecastLabel = initW.forecastLabel;
    this.rainIntensity = initW.rainIntensity;

    // Initialize live Ghost Car recording & PB hologram playback
    this.ghostEnabled = this.config.ghostEnabled !== false;
    this.ghostRecorder.reset();
    this.ghostDeltaMs = null;
    this.activeGhostLap = loadGhostForCircuit(this.config.circuitId);
    this.rebuildGhostRig();

    this.gameState = 'playing';
    document.body.dataset.state = 'playing';
    this.updateRacingLineVisibility();
    this.applyAtmosphereMood(false);
    this.callbacks.onStateChange('playing');

    // Time Trial, Qualifying or ?autostart=1 launches immediately; Grand Prix plays the full showcase + 3-2-1 orbit intro!
    if (this.config.mode === 'timetrial' || this.isQualifying || skipIntro) {
      this.preRaceActive = false;
      this.preRaceElapsed = PRE_RACE_TIMINGS.goEnd;
      this.preRacePhase = 'none';
      this.countdownNumber = null;
      this.lastPreRaceBeepPhase = 'none';
      this.countdownStage = -2;
      this.countdownTimer = 0;
      this.setStartLights(0);
    } else {
      this.preRaceActive = true;
      this.preRaceElapsed = 0;
      this.preRacePhase = 'map';
      this.countdownNumber = null;
      this.lastPreRaceBeepPhase = 'map';
      this.countdownStage = 0;
      this.countdownTimer = 0;
      this.setStartLights(0);
    }

    // Snap camera immediately to intro establishing shot and render first frame (zero stale garage frame!)
    this.camInitialized = false;
    this.updateCamera(0.016, true);
    this.renderer.render(this.scene, this.camera);
    this.pushHud(true);
  }

  public startQualifying(): void {
    this.config = { ...this.config, mode: 'race', qualifyingMode: true, gridSlotOverride: undefined };
    this.startRace(true, true);
  }

  public startRaceFromQualifying(): void {
    const earnedSlot = this.qualifyingGridSlot ?? 3;
    this.config = { ...this.config, mode: 'race', qualifyingMode: false, gridSlotOverride: earnedSlot };
    this.startRace(true, false);
  }

  public toggleRacingLine(): boolean {
    const current = this.config.racingLine !== undefined ? this.config.racingLine : this.config.assists === 'standard';
    const next = !current;
    this.config = { ...this.config, racingLine: next };
    this.updateRacingLineVisibility();
    this.pushHud(true);
    return next;
  }

  public getReplayFrames(): ReplayFrame[] {
    return this.replayRecorder.frames;
  }

  public setReplayActive(active: boolean, cameraMode: 'chase' | 'orbit' = 'chase'): void {
    this.replayActive = active;
    this.replayCameraMode = cameraMode;
    if (!active) {
      this.camInitialized = false;
    }
  }

  public applyReplayTime(timeMs: number, cameraMode: 'chase' | 'orbit'): ReplayFrame | null {
    const frame = sampleReplayFrame(this.replayRecorder.frames, timeMs);
    if (!frame) return null;
    this.replayCameraMode = cameraMode;

    const playerRig = this.carRigs.get('player');
    if (playerRig) {
      playerRig.root.position.set(frame.player.x, frame.player.y, frame.player.z);
      playerRig.root.rotation.order = 'YXZ';
      playerRig.root.rotation.set(0, frame.player.heading, 0);
      playerRig.root.visible = true;
    }
    for (const cPose of frame.cars) {
      const rig = this.carRigs.get(cPose.id);
      if (rig) {
        rig.root.position.set(cPose.x, cPose.y, cPose.z);
        rig.root.rotation.order = 'YXZ';
        rig.root.rotation.set(0, cPose.heading, 0);
        rig.root.visible = true;
      }
    }

    const hx = Math.sin(frame.player.heading);
    const hz = Math.cos(frame.player.heading);
    if (cameraMode === 'orbit') {
      this.replayOrbitAngle += 0.012;
      const dist = 8.4;
      this.camera.position.set(
        frame.player.x + Math.sin(this.replayOrbitAngle) * dist,
        frame.player.y + 3.1,
        frame.player.z + Math.cos(this.replayOrbitAngle) * dist
      );
    } else {
      this.camera.position.set(
        frame.player.x - hx * 7.6,
        frame.player.y + 2.85,
        frame.player.z - hz * 7.6
      );
    }
    this.camera.lookAt(frame.player.x, frame.player.y + 0.8, frame.player.z);
    this.renderer.render(this.scene, this.camera);
    return frame;
  }

  public skipPreRaceIntro(): void {
    if (!this.preRaceActive || this.gameState !== 'playing') return;
    if (this.preRacePhase === 'go' || this.preRacePhase === 'none') return;
    this.preRaceElapsed = PRE_RACE_TIMINGS.count1End;
    this.preRacePhase = 'go';
    this.countdownNumber = null;
    this.countdownStage = -1;
    this.countdownTimer = 0;
    this.lastPreRaceBeepPhase = 'go';
    this.setStartLights(0);
    this.audio.playCountdownBeep(true);
    this.camInitialized = false;
    this.updateCamera(0.016, true);
    this.renderer.render(this.scene, this.camera);
    this.pushHud(true);
  }

  public toggleAssists(): void {
    this.config.assists = this.config.assists === 'standard' ? 'pro' : 'standard';
    this.updateRacingLineVisibility();
    this.pushHud(true);
  }

  public togglePitMenu(open?: boolean): void {
    if (this.gameState !== 'playing' || this.preRaceActive) return;
    const next = open !== undefined ? open : !this.pitOpen;
    if (next === this.pitOpen) return;
    this.pitOpen = next;
    this.pushHud(true);
  }

  public setPitStrategy(partial: {
    compound?: TireCompound;
    frontWing?: number;
    rearWing?: number;
  }): void {
    if (partial.compound) {
      this.pitSelectedCompound = partial.compound;
    }
    if (partial.frontWing !== undefined) {
      this.pitQueuedFrontWing = clampWingLevel(partial.frontWing);
    }
    if (partial.rearWing !== undefined) {
      this.pitQueuedRearWing = clampWingLevel(partial.rearWing);
    }
    const player = this.cars.find((c) => c.isPlayer);
    if (player && this.pitPhase === 'servicing') {
      // Allow live tweaks during service; extend duration slightly if wings change mid-stop
      this.pitDurationSec = Math.max(
        this.pitElapsedSec + 0.35,
        estimatePitStopDurationSec(
          { frontWing: player.frontWing, rearWing: player.rearWing },
          { frontWing: this.pitQueuedFrontWing, rearWing: this.pitQueuedRearWing }
        )
      );
    }
    this.pushHud(true);
  }

  public toggleBoxQueued(): void {
    if (this.gameState !== 'playing' || this.preRaceActive || this.pitPhase === 'servicing') return;
    const player = this.cars.find((c) => c.isPlayer);
    if (!player) return;
    if (isTrackInPitWindow(player.trackT)) {
      this.beginPitStop();
      return;
    }
    this.boxQueued = !this.boxQueued;
    this.pushHud(true);
  }

  public triggerPitNow(): void {
    if (this.gameState !== 'playing' || this.preRaceActive || this.pitPhase === 'servicing') return;
    this.beginPitStop();
  }

  private beginPitStop(): void {
    const player = this.cars.find((c) => c.isPlayer);
    if (!player) return;
    this.pitPhase = 'servicing';
    this.pitElapsedSec = 0;
    this.pitDurationSec = estimatePitStopDurationSec(
      { frontWing: player.frontWing, rearWing: player.rearWing },
      { frontWing: this.pitQueuedFrontWing, rearWing: this.pitQueuedRearWing }
    );
    this.boxQueued = false;
    this.pitOpen = true;
    player.vx = 0;
    player.vz = 0;
    player.speed = 0;
    player.lateralSpeed = 0;
    player.angularVel = 0;
    this.audio.playWheelGun();
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.gameState === 'photo') {
      this.exitPhotoMode();
      return;
    }
    if (this.gameState === 'playing') {
      this.gameState = 'paused';
      document.body.dataset.state = 'paused';
      this.keys.clear();
      this.audio.setMusicMode('paused');
      this.audio.updateTelemetry(0, 0, 0, false, false);
      this.callbacks.onStateChange('paused');
    } else if (this.gameState === 'paused') {
      this.gameState = 'playing';
      document.body.dataset.state = 'playing';
      this.audio.setMusicMode('playing');
      this.lastTime = performance.now();
      this.callbacks.onStateChange('playing');
    }
    this.pushHud(true);
  }

  public enterPhotoMode(): PhotoSettings | null {
    if (this.gameState !== 'playing' && this.gameState !== 'paused') return null;
    const player = this.cars.find((c) => c.isPlayer);
    if (!player) return null;

    this.photoReturnState = this.gameState;
    this.gameState = 'photo';
    document.body.dataset.state = 'photo';
    this.keys.clear();
    this.photoActivePointers.clear();
    this.photoDragging = false;
    this.audio.setMusicMode('paused');
    this.audio.updateTelemetry(0, 0, 0, false, false);

    // Seed camera seamlessly from the current frozen race view
    this.photoPos.copy(this.camera.position);
    this.syncPhotoOrbitFromCamera(player);
    this.syncPhotoFreeFromCamera();

    const focusDistance = computeAutoFocusDistance(this.camera.position, {
      x: player.x,
      y: player.y + 0.72,
      z: player.z,
    });

    this.photoSettings = {
      ...DEFAULT_PHOTO_SETTINGS,
      fov: Math.round(clampPhotoNumber(this.camera.fov, 24, 88)),
      focusDistance,
    };

    this.renderPhotoFrame();
    this.callbacks.onStateChange('photo');
    this.pushHud(true);
    return { ...this.photoSettings };
  }

  public exitPhotoMode(): void {
    if (this.gameState !== 'photo') return;
    this.photoDragging = false;
    this.photoActivePointers.clear();
    this.keys.clear();
    this.gameState = this.photoReturnState;
    document.body.dataset.state = this.photoReturnState;
    this.lastTime = performance.now();
    this.camera.rotation.order = 'XYZ';
    this.camera.rotation.z = 0;
    this.camInitialized = false;
    this.updateCamera(0.016, true);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
    if (this.photoReturnState === 'playing') {
      this.audio.setMusicMode('playing');
    }
    this.callbacks.onStateChange(this.photoReturnState);
    this.pushHud(true);
  }

  public getPhotoSettings(): PhotoSettings {
    return { ...this.photoSettings };
  }

  public setPhotoSettings(partial: Partial<PhotoSettings>): void {
    const prevMode = this.photoSettings.camMode;
    this.photoSettings = { ...this.photoSettings, ...partial };
    const player = this.cars.find((c) => c.isPlayer);
    if (partial.camMode && partial.camMode !== prevMode && player) {
      if (partial.camMode === 'free') {
        this.syncPhotoFreeFromCamera();
      } else {
        this.syncPhotoOrbitFromCamera(player);
      }
    }
    if (this.gameState === 'photo') {
      this.renderPhotoFrame();
    }
  }

  public applyPhotoPreset(preset: PhotoPresetId): Partial<PhotoSettings> {
    const player = this.cars.find((c) => c.isPlayer);
    let patch: Partial<PhotoSettings> = { camMode: 'orbit', roll: 0 };

    if (preset === 'chase') {
      this.photoOrbitYaw = Math.PI;
      this.photoOrbitPitch = 0.22;
      this.photoOrbitDist = 7.8;
      patch = { camMode: 'orbit', fov: 50, roll: 0 };
    } else if (preset === 'front') {
      this.photoOrbitYaw = 0.56;
      this.photoOrbitPitch = 0.14;
      this.photoOrbitDist = 5.4;
      patch = { camMode: 'orbit', fov: 42, roll: 0 };
    } else if (preset === 'side') {
      this.photoOrbitYaw = 1.57;
      this.photoOrbitPitch = 0.12;
      this.photoOrbitDist = 6.2;
      patch = { camMode: 'orbit', fov: 40, roll: -4 };
    } else if (preset === 'rear') {
      this.photoOrbitYaw = -2.65;
      this.photoOrbitPitch = 0.16;
      this.photoOrbitDist = 5.2;
      patch = { camMode: 'orbit', fov: 44, roll: 0 };
    } else if (preset === 'heli') {
      this.photoOrbitYaw = -2.25;
      this.photoOrbitPitch = 0.62;
      this.photoOrbitDist = 20.5;
      patch = { camMode: 'orbit', fov: 52, roll: 0 };
    }

    this.photoSettings = { ...this.photoSettings, ...patch };
    if (player) {
      this.updatePhotoCameraTransform(player);
      const focusDistance = computeAutoFocusDistance(this.camera.position, {
        x: player.x,
        y: player.y + 0.72,
        z: player.z,
      });
      this.photoSettings.focusDistance = focusDistance;
      patch.focusDistance = focusDistance;
    }
    if (this.gameState === 'photo') {
      this.renderPhotoFrame();
    }
    return patch;
  }

  public autoFocusPhotoOnCar(): number {
    const player = this.cars.find((c) => c.isPlayer);
    if (!player) return this.photoSettings.focusDistance;
    const dist = computeAutoFocusDistance(this.camera.position, {
      x: player.x,
      y: player.y + 0.72,
      z: player.z,
    });
    this.photoSettings.focusDistance = dist;
    if (this.gameState === 'photo') {
      this.renderPhotoFrame();
    }
    return dist;
  }

  public nudgePhotoCamera(strafe: number, vertical: number, forward: number): void {
    if (this.gameState !== 'photo') return;
    if (this.photoSettings.camMode === 'orbit') {
      this.photoOrbitYaw += strafe * 0.16;
      this.photoOrbitPitch = clampPhotoNumber(this.photoOrbitPitch + vertical * 0.12, 0.03, 1.38);
      this.photoOrbitDist = clampPhotoNumber(this.photoOrbitDist - forward * 1.4, 2.5, 50);
    } else {
      this.movePhotoRelative(strafe * 1.2, vertical * 1.0, forward * 1.4);
    }
    this.renderPhotoFrame();
  }

  public capturePhotoScreenshot(circuitName: string): { dataUrl: string; filename: string } | null {
    if (this.gameState !== 'photo') return null;
    this.audio.playShutterClick();

    // Force a fresh synchronous frame onto the WebGL drawing buffer before reading it
    this.renderPhotoFrame();

    const src = this.renderer.domElement;
    const w = src.width || 1280;
    const h = src.height || 720;

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    // 1. Draw real 3D WebGL frame with active color grading & exposure filter
    ctx.save();
    ctx.filter = buildPhotoCssFilter(this.photoSettings);
    ctx.drawImage(src, 0, 0, w, h);
    ctx.restore();

    // 2. Color tint overlay from active filter preset
    const filterDef = getPhotoFilterDef(this.photoSettings.filter);
    if (filterDef.tintColor && filterDef.tintAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = filterDef.tintAlpha;
      ctx.fillStyle = filterDef.tintColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 3. Soft radial vignette
    if (this.photoSettings.vignette > 0) {
      const vigStrength = (this.photoSettings.vignette / 100) * 0.72;
      const grad = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.28,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${vigStrength.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // 4. Optional 2.39:1 cinema letterbox bars
    const targetAspect = 2.39;
    let barH = 0;
    if (this.photoSettings.letterbox && w / h < targetAspect) {
      const contentH = w / targetAspect;
      barH = Math.max(0, Math.floor((h - contentH) / 2));
      ctx.fillStyle = '#05070a';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
    }

    // 5. Optional crisp APEX CORSA broadcast watermark badge
    if (this.photoSettings.watermark) {
      const player = this.cars.find((c) => c.isPlayer);
      const speedKmh = player ? Math.round(Math.abs(player.speed) * 3.6) : 0;
      const fStop = formatApertureFStop(this.photoSettings.aperture);
      const scale = Math.max(0.75, Math.min(2.2, Math.min(w, h) / 720));
      const padX = Math.round(28 * scale);
      const padY = Math.round(24 * scale) + barH;

      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 10 * scale;

      // Red chevron bar
      const badgeText = 'APEX CORSA';
      ctx.font = `italic 700 ${Math.round(22 * scale)}px "Chakra Petch", system-ui, sans-serif`;
      const textW = ctx.measureText(badgeText).width;
      ctx.fillStyle = '#e10600';
      ctx.fillRect(w - padX - textW - Math.round(14 * scale), h - padY - Math.round(24 * scale), Math.round(4 * scale), Math.round(22 * scale));

      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.fillText(badgeText, w - padX, h - padY - Math.round(4 * scale));

      ctx.font = `600 ${Math.round(11 * scale)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.fillStyle = 'rgba(226,232,240,0.82)';
      const metaParts = [circuitName.toUpperCase(), `${speedKmh} KM/H`, `${Math.round(this.photoSettings.fov)}°`];
      if (fStop !== 'OFF') metaParts.push(fStop);
      ctx.fillText(metaParts.join(' · '), w - padX, h - padY + Math.round(12 * scale));
      ctx.restore();
    }

    const slug = circuitName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return {
      dataUrl: out.toDataURL('image/png'),
      filename: `apex-corsa-${slug || 'shot'}-${Date.now()}.png`,
    };
  }

  private syncPhotoOrbitFromCamera(player: CarState): void {
    const tx = player.x;
    const ty = player.y + 0.72;
    const tz = player.z;
    const dx = this.camera.position.x - tx;
    const dy = this.camera.position.y - ty;
    const dz = this.camera.position.z - tz;
    const horizDist = Math.max(0.1, Math.hypot(dx, dz));
    const totalDist = Math.hypot(dx, dy, dz);
    this.photoOrbitDist = clampPhotoNumber(totalDist, 2.5, 50);
    this.photoOrbitPitch = clampPhotoNumber(Math.atan2(dy, horizDist), 0.03, 1.38);
    const worldYaw = Math.atan2(dx, dz);
    this.photoOrbitYaw = worldYaw - player.heading;
  }

  private syncPhotoFreeFromCamera(): void {
    this.photoPos.copy(this.camera.position);
    this.camera.getWorldDirection(this.photoForwardVec);
    this.photoPitch = clampPhotoNumber(
      Math.asin(Math.max(-0.99, Math.min(0.99, this.photoForwardVec.y))),
      -1.35,
      1.35
    );
    this.photoYaw = Math.atan2(-this.photoForwardVec.x, -this.photoForwardVec.z);
  }

  private movePhotoRelative(strafe: number, vertical: number, forward: number): void {
    const sinY = Math.sin(this.photoYaw);
    const cosY = Math.cos(this.photoYaw);
    const cosP = Math.cos(this.photoPitch);
    const sinP = Math.sin(this.photoPitch);

    this.photoForwardVec.set(-sinY * cosP, sinP, -cosY * cosP).normalize();
    this.photoRightVec.crossVectors(this.photoForwardVec, this.photoUpVec).normalize();

    this.photoPos.addScaledVector(this.photoForwardVec, forward);
    this.photoPos.addScaledVector(this.photoRightVec, strafe);
    this.photoPos.y += vertical;
    this.photoPos.y = Math.max(0.45, Math.min(120, this.photoPos.y));
  }

  private stepPhotoCameraInput(dt: number): void {
    const speedBoost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 2.4 : 1.0;
    const fwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const vert =
      (this.keys.has('KeyE') || this.keys.has('Space') ? 1 : 0) -
      (this.keys.has('KeyQ') || this.keys.has('KeyC') ? 1 : 0);

    if (fwd === 0 && strafe === 0 && vert === 0) return;

    if (this.photoSettings.camMode === 'orbit') {
      this.photoOrbitYaw -= strafe * dt * 1.45 * speedBoost;
      this.photoOrbitPitch = clampPhotoNumber(
        this.photoOrbitPitch + vert * dt * 0.95 * speedBoost,
        0.03,
        1.38
      );
      this.photoOrbitDist = clampPhotoNumber(
        this.photoOrbitDist - fwd * dt * 10.5 * speedBoost,
        2.5,
        50
      );
    } else {
      const moveSpeed = 12 * speedBoost * dt;
      this.movePhotoRelative(strafe * moveSpeed, vert * moveSpeed * 0.85, fwd * moveSpeed);
    }
  }

  private updatePhotoCameraTransform(player: CarState): void {
    if (Math.abs(this.camera.fov - this.photoSettings.fov) > 0.05) {
      this.camera.fov = this.photoSettings.fov;
      this.camera.updateProjectionMatrix();
    }

    if (this.photoSettings.camMode === 'orbit') {
      const worldYaw = player.heading + this.photoOrbitYaw;
      const cosP = Math.cos(this.photoOrbitPitch);
      const cx = player.x + Math.sin(worldYaw) * cosP * this.photoOrbitDist;
      const cy = Math.max(player.y + 0.42, player.y + 0.72 + Math.sin(this.photoOrbitPitch) * this.photoOrbitDist);
      const cz = player.z + Math.cos(worldYaw) * cosP * this.photoOrbitDist;
      this.camera.position.set(cx, cy, cz);
      this.photoPos.copy(this.camera.position);
      this.photoLookTarget.set(player.x, player.y + 0.72, player.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.lookAt(this.photoLookTarget);
    } else {
      this.camera.position.copy(this.photoPos);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.photoYaw;
      this.camera.rotation.x = this.photoPitch;
      this.camera.rotation.z = 0;
    }

    if (Math.abs(this.photoSettings.roll) > 0.05) {
      this.camera.rotateZ((this.photoSettings.roll * Math.PI) / 180);
    }
  }

  private renderPhotoFrame(): void {
    const player = this.cars.find((c) => c.isPlayer);
    if (!player) return;
    this.updatePhotoCameraTransform(player);

    const aperture01 = Math.max(0, Math.min(1, this.photoSettings.aperture / 100));
    if (aperture01 > 0.015) {
      if (!this.photoDofPass) {
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        const pr = this.renderer.getPixelRatio();
        this.photoDofPass = new PhotoDofPass(Math.floor(w * pr), Math.floor(h * pr));
      }
      this.photoDofPass.render(
        this.renderer,
        this.scene,
        this.camera,
        this.photoSettings.focusDistance,
        aperture01
      );
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
  }

  public returnToTitle(targetView: 'menu' | 'garage' = 'menu'): void {
    this.gameState = 'title';
    this.titleView = targetView;
    this.titleCamTransition = null;
    this.preRaceActive = false;
    this.preRacePhase = 'none';
    this.countdownNumber = null;
    document.body.dataset.state = 'title';
    this.keys.clear();
    this.sectorFlash = null;
    this.countdownStage = -2;
    this.setStartLights(0);
    if (this.ghostRig) {
      this.scene.remove(this.ghostRig.root);
      this.ghostDisposeStyle?.();
      this.ghostDisposeStyle = null;
      this.ghostRig.dispose();
      this.ghostRig = null;
    }
    this.ghostDeltaMs = null;
    this.audio.setMusicMode('title');
    this.audio.updateTelemetry(0, 0, 0, false, false);
    if (targetView === 'garage') {
      this.setTitleView('garage');
    } else {
      this.rebuildCars();
      this.applyAtmosphereMood(true);
      this.camInitialized = false;
      this.updateCamera(0.016, true);
    }
    this.callbacks.onStateChange('title');
    this.pushHud(true);
  }

  public resetPlayerToTrack(): void {
    const player = this.cars.find((c) => c.isPlayer);
    if (!player) return;
    const s = this.trackData.samples[player.trackIdx];
    player.x = s.x;
    player.y = s.y;
    player.z = s.z;
    player.heading = s.heading;
    player.vx = 0;
    player.vz = 0;
    player.speed = 0;
    player.lateralSpeed = 0;
    player.angularVel = 0;
    player.wrongWay = false;
    player.offTrack = false;
    const slope = computeSlopeAngles(s.tx, s.ty, s.tz, s.rx, s.rz, s.heading);
    player.groundPitch = slope.groundPitch;
    player.groundRoll = slope.groundRoll;
    player.bodyPitch = 0;
    player.bodyRoll = 0;
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    this.camInitialized = false;
    this.pushHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.pushHud(true);
  }

  public toggleMusic(): void {
    this.audio.unlock();
    this.audio.setMusicMuted(!this.audio.isMusicMuted());
    this.pushHud(true);
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public setAudioSettings(partial: Partial<AudioSettings>): void {
    this.audio.setAudioSettings(partial);
  }

  public getAudioSettings(): AudioSettings {
    return this.audio.getAudioSettings();
  }

  public previewAudioRev(): void {
    this.audio.setTeamProfile(this.config.teamId);
    this.audio.previewRevBlip();
  }

  public setTouchInput(partial: Partial<CarInput>): void {
    this.touchInput = { ...this.touchInput, ...partial };
  }

  private setStartLights(count: number): void {
    if (!this.builtTrack) return;
    this.builtTrack.startLightMats.forEach((m, i) => {
      const lit = i < count;
      m.emissiveIntensity = lit ? 3.2 : 0.0;
      m.color.setHex(lit ? 0xff1a1a : 0x260808);
    });
  }

  private rebuildWorld(): void {
    if (this.builtTrack) {
      this.scene.remove(this.builtTrack.group);
      this.builtTrack.dispose();
      this.builtTrack = null;
    }
    if (this.racingLineMesh) {
      this.scene.remove(this.racingLineMesh);
      this.racingLineMesh.geometry.dispose();
      (this.racingLineMesh.material as THREE.Material).dispose();
      this.racingLineMesh = null;
    }
    if (this.rainPoints) {
      this.scene.remove(this.rainPoints);
      this.rainPoints.geometry.dispose();
      (this.rainPoints.material as THREE.Material).dispose();
      this.rainPoints = null;
    }
    if (this.tireSprayPoints) {
      this.scene.remove(this.tireSprayPoints);
      this.tireSprayPoints.geometry.dispose();
      (this.tireSprayPoints.material as THREE.Material).dispose();
      this.tireSprayPoints = null;
    }
    if (this.sparkMesh) {
      this.scene.remove(this.sparkMesh);
      this.sparkMesh.geometry.dispose();
      (this.sparkMesh.material as THREE.Material).dispose();
      this.sparkMesh = null;
    }
    if (this.cornerSparkGlowMesh) {
      this.scene.remove(this.cornerSparkGlowMesh);
      this.cornerSparkGlowMesh.geometry.dispose();
      (this.cornerSparkGlowMesh.material as THREE.Material).dispose();
      this.cornerSparkGlowMesh = null;
    }
    this.cornerSparkAccum.clear();
    this.cornerSparkGlowAlpha = 0;
    if (this.leafMesh) {
      this.scene.remove(this.leafMesh);
      this.leafMesh.geometry.dispose();
      (this.leafMesh.material as THREE.Material).dispose();
      this.leafMesh = null;
      this.leafPos = null;
      this.leafVel = null;
      this.leafRot = null;
    }
    if (this.nightLightsGroup) {
      this.scene.remove(this.nightLightsGroup);
      this.nightLightsGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else (m.material as THREE.Material).dispose();
        }
      });
      this.nightLightsGroup = null;
    }
    this.trackLightFixtures = [];
    this.trackLightDynamicLights = [];
    this.trackLightLampMat = null;
    this.trackLightConeMat = null;
    this.trackLightPoolMat = null;
    this.trackLightStripMat = null;
    this.trackLightConesMesh = null;
    this.trackLightPoolsMesh = null;
    this.trackLightStripsMesh = null;

    const { biome } = this.trackData.circuit;
    const isWet = this.config.weather === 'wet' || this.config.story?.atmosphere === 'rain';
    const effTod = resolveEffectiveTimeOfDay(this.config.timeOfDay, biome.isNight, this.config.story?.atmosphere);
    const atm = getTimeOfDayAtmosphere(effTod, biome);
    const isNight = atm.isNight;
    const isOvercast = this.config.weather === 'overcast';

    const fogColor = new THREE.Color(
      isNight ? atm.fogColor : isWet ? '#4a5763' : isOvercast ? '#9cb0c2' : atm.fogColor
    );
    this.scene.background = fogColor;
    this.scene.fog = new THREE.FogExp2(
      fogColor.getHex(),
      isNight ? atm.fogDensity : isWet ? atm.fogDensity * 1.4 : atm.fogDensity
    );

    this.sunLight.color.set(isNight ? atm.sunColor : isWet ? '#cbd5e1' : atm.sunColor);
    this.sunLight.intensity = isNight
      ? atm.sunIntensity
      : isWet
        ? atm.sunIntensity * 0.55
        : isOvercast
          ? atm.sunIntensity * 0.72
          : atm.sunIntensity;
    this.sunLight.position.set(...atm.sunPos);
    this.hemiLight.color.set(isNight ? atm.hemiSky : isWet ? '#94a3b8' : atm.hemiSky);
    this.hemiLight.groundColor.set(atm.hemiGround);
    this.hemiLight.intensity = isNight ? atm.hemiIntensity : isWet ? atm.hemiIntensity * 0.85 : atm.hemiIntensity;

    const theme = this.config.story?.neonTheme ?? 'jeddah';
    const neonHex =
      theme === 'vegas'
        ? '#f472b6'
        : theme === 'abudhabi'
          ? '#00e5ff'
          : theme === 'singapore'
            ? '#38bdf8'
            : theme === 'desert'
              ? '#fbbf24'
              : '#00e5ff';

    const isGoldenHour = effTod === 'sunrise' || effTod === 'sunset' || effTod === 'evening';
    const giTrack = getGraphicIntensityProfile(this.graphicIntensity);
    this.builtTrack = buildTrackEnvironment(
      this.trackData,
      isWet ? 'wet' : this.config.weather,
      this.maxAniso,
      !this.isSoftwareGl,
      {
        isNight,
        neonHex,
        sunPos: atm.sunPos,
        sunColor: atm.sunColor,
        isGoldenHour,
        cloudSteps: this.isSoftwareGl ? 4 : giTrack.cloudSteps,
        cloudQuality: this.isSoftwareGl ? 0 : giTrack.cloudQuality,
      }
    );
    this.scene.add(this.builtTrack.group);
    this.renderer.shadowMap.needsUpdate = true;

    this.lastEnvKey = '';
    this.updateSkyCanopyEnvironment(atm, isWet);
    this.buildRacingLine();
    this.buildSparks();
    this.buildDriftingLeaves();
    if (isWet || this.config.dynamicWeather) {
      this.buildRain();
      this.buildTireSpray();
      const rp = this.rainPoints as THREE.Points | null;
      if (!isWet && rp) {
        (rp.material as THREE.PointsMaterial).opacity = 0;
        rp.visible = false;
      }
    }
    if (isNight) {
      // Softly darken daylight architectural materials & dial back studio PMREM reflections for midnight contrast
      const tinted = new Set<THREE.Material>();
      this.builtTrack.group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (tinted.has(m)) continue;
          if (m instanceof THREE.MeshStandardMaterial) {
            m.envMapIntensity = 0.12;
            const lum = 0.2126 * m.color.r + 0.7152 * m.color.g + 0.0722 * m.color.b;
            const emLum = m.emissive.r + m.emissive.g + m.emissive.b;
            if (lum > 0.35 && emLum < 0.05) {
              m.color.multiplyScalar(0.22);
              m.roughness = Math.min(0.95, Math.max(0.62, m.roughness));
            }
          }
          tinted.add(m);
        }
      });
    }
    this.buildTrackLights();
    this.rebuildCars();
    this.applyAtmosphereMood(this.gameState === 'title');
    this.updateRacingLineVisibility();
  }

  private applyAtmosphereMood(isTitleSunset: boolean): void {
    const { biome } = this.trackData.circuit;
    const isWet = this.config.weather === 'wet';
    const isOvercast = this.config.weather === 'overcast';

    if (isTitleSunset) {
      const player = this.cars.find((c) => c.isPlayer) ?? this.cars[0];
      const h = player ? player.heading : this.trackData.samples[0]?.heading ?? Math.PI;
      const fwdX = Math.sin(h);
      const fwdZ = Math.cos(h);
      const leftX = Math.cos(h);
      const leftZ = -Math.sin(h);
      const sunVec = new THREE.Vector3(fwdX + leftX * 0.44, 0.14, fwdZ + leftZ * 0.44).normalize();

      const fogCol = new THREE.Color('#d97128');
      this.scene.background = fogCol;
      this.scene.fog = new THREE.FogExp2(fogCol.getHex(), 0.0032);

      this.sunLight.color.set('#ffaa4c');
      this.sunLight.intensity = 3.2;
      this.sunLight.position.set(
        (player?.x ?? 0) + sunVec.x * 160,
        (player?.y ?? 0) + 42,
        (player?.z ?? 0) + sunVec.z * 160
      );
      this.rimLight.intensity = 0.65;
      this.hemiLight.color.set('#ffb057');
      this.hemiLight.groundColor.set('#2c1209');
      this.hemiLight.intensity = 1.05;

      if (this.builtTrack) {
        this.builtTrack.skyUniforms.topColor.value.set('#8e3214');
        this.builtTrack.skyUniforms.bottomColor.value.set('#ffbf4a');
        this.builtTrack.skyUniforms.sunDir.value.copy(sunVec);
        this.builtTrack.skyUniforms.sunColor.value.set('#ffec9e');
        this.builtTrack.skyUniforms.cloudOpacity.value = 0.28;
      }
      this.updateSkyCanopyEnvironment(
        {
          ...getTimeOfDayAtmosphere('sunset', biome),
          skyTop: '#8e3214',
          skyHorizon: '#ffbf4a',
          sunColor: '#ffec9e',
          sunPos: [sunVec.x * 160, 42, sunVec.z * 160],
        },
        false
      );
      this.currentActiveSunPos = [
        (player?.x ?? 0) + sunVec.x * 160,
        (player?.y ?? 0) + 42,
        (player?.z ?? 0) + sunVec.z * 160,
      ];
      this.updateTrackLightAppearance('sunset', false, false);
      this.updateHeadlightBeams(true);
      if (this.ghostRig) {
        this.ghostRig.root.visible = false;
      }
      return;
    }

    const effTod = resolveEffectiveTimeOfDay(this.config.timeOfDay, biome.isNight, this.config.story?.atmosphere);
    const atm = getTimeOfDayAtmosphere(effTod, biome);

    if (!isTitleSunset && atm.isNight) {
      const theme = this.config.story?.neonTheme ?? (this.config.circuitId === 'singapore' ? 'singapore' : 'jeddah');
      const horizonHex =
        theme === 'vegas'
          ? '#2a1142'
          : theme === 'abudhabi'
            ? '#0a2d3d'
            : theme === 'singapore'
              ? atm.skyHorizon
              : theme === 'desert'
                ? '#2c1f14'
                : '#111d36';
      const fogCol = new THREE.Color(theme === 'vegas' ? '#130b24' : atm.fogColor);
      this.scene.background = fogCol;
      this.scene.fog = new THREE.FogExp2(fogCol.getHex(), atm.fogDensity);

      this.sunLight.color.set(theme === 'vegas' ? '#c084fc' : theme === 'desert' ? '#fcd34d' : atm.sunColor);
      this.sunLight.intensity = atm.sunIntensity;
      this.sunLight.position.set(...atm.sunPos);
      this.currentActiveSunPos = [atm.sunPos[0], atm.sunPos[1], atm.sunPos[2]];
      this.rimLight.intensity = atm.rimIntensity;
      this.hemiLight.color.set(theme === 'abudhabi' ? '#0891b2' : theme === 'vegas' ? '#9333ea' : atm.hemiSky);
      this.hemiLight.groundColor.set(atm.hemiGround);
      this.hemiLight.intensity = atm.hemiIntensity;

      if (this.builtTrack) {
        this.builtTrack.skyUniforms.topColor.value.set(atm.skyTop);
        this.builtTrack.skyUniforms.bottomColor.value.set(horizonHex);
        this.builtTrack.skyUniforms.sunDir.value.set(0.2, -0.15, -0.9).normalize();
        this.builtTrack.skyUniforms.sunColor.value.set(theme === 'vegas' ? '#f472b6' : '#38bdf8');
        this.builtTrack.skyUniforms.cloudOpacity.value = atm.cloudOpacity;
        this.builtTrack.skyUniforms.sunbreak.value = 0;
      }
      this.updateSkyCanopyEnvironment(atm, isWet);
      this.updateTrackLightAppearance(effTod, true, isWet);
      this.updateHeadlightBeams(true);
      return;
    }

    const fogColor = new THREE.Color(isWet ? '#4a5763' : isOvercast ? '#9cb0c2' : atm.fogColor);
    this.scene.background = fogColor;
    this.scene.fog = new THREE.FogExp2(fogColor.getHex(), isWet ? atm.fogDensity * 1.4 : atm.fogDensity);

    this.rimLight.intensity = atm.rimIntensity;
    this.sunLight.color.set(isWet ? '#cbd5e1' : atm.sunColor);
    this.sunLight.intensity = isWet ? atm.sunIntensity * 0.55 : isOvercast ? atm.sunIntensity * 0.72 : atm.sunIntensity;
    this.sunLight.position.set(...atm.sunPos);
    this.currentActiveSunPos = [atm.sunPos[0], atm.sunPos[1], atm.sunPos[2]];
    this.hemiLight.color.set(isWet ? '#94a3b8' : atm.hemiSky);
    this.hemiLight.groundColor.set(atm.hemiGround);
    this.hemiLight.intensity = isWet ? atm.hemiIntensity * 0.85 : atm.hemiIntensity;

    if (this.builtTrack) {
      this.builtTrack.skyUniforms.topColor.value.set(isWet ? '#2c3d4f' : isOvercast ? '#63788f' : atm.skyTop);
      this.builtTrack.skyUniforms.bottomColor.value.set(isWet ? '#647687' : isOvercast ? '#b8cad8' : atm.skyHorizon);
      this.builtTrack.skyUniforms.sunDir.value.set(...atm.sunPos).normalize();
      this.builtTrack.skyUniforms.sunColor.value.set(isWet ? '#cbd5e1' : atm.sunColor);
      this.builtTrack.skyUniforms.cloudOpacity.value = isWet ? 0.28 : isOvercast ? 0.34 : atm.cloudOpacity;
      this.builtTrack.skyUniforms.sunbreak.value = isWet ? 0 : atm.sunbreak;
    }
    this.updateSkyCanopyEnvironment(atm, isWet);
    this.updateTrackLightAppearance(effTod, false, isWet);
    const lowLight = effTod === 'sunset' || effTod === 'sunrise' || effTod === 'evening' || isWet;
    this.updateHeadlightBeams(lowLight);
  }

  private updateSkyCanopyEnvironment(atm: TimeOfDayAtmosphere, isWet: boolean): void {
    const key = `${atm.id}|${atm.skyTop}|${atm.skyHorizon}|${atm.sunColor}|${atm.isNight ? 1 : 0}|${isWet ? 1 : 0}`;
    if (key === this.lastEnvKey) return;
    this.lastEnvKey = key;

    const rawTex = createSkyCanopyEnvTexture({
      skyTop: atm.skyTop,
      skyHorizon: atm.skyHorizon,
      sunColor: atm.sunColor,
      isNight: atm.isNight,
      isWet,
      sunPos: atm.sunPos,
    });
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const newEnv = pmrem.fromEquirectangular(rawTex).texture;
    rawTex.dispose();
    pmrem.dispose();

    if (this.dynamicEnvTex) {
      this.dynamicEnvTex.dispose();
    }
    this.dynamicEnvTex = newEnv;
    this.scene.environment = newEnv;
  }

  private updateHeadlightBeams(on: boolean): void {
    for (const rig of this.carRigs.values()) {
      if (rig.headlightBeam) {
        rig.headlightBeam.visible = on;
      }
    }
  }

  private buildDriftingLeaves(): void {
    const count = this.config.circuitId === 'singapore' ? 28 : 110;
    if (!this.leafTex) this.leafTex = createLeafTexture();
    const geo = new THREE.PlaneGeometry(0.28, 0.28);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.leafTex,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    this.baseLeafCount = count;
    const giLeaves = getGraphicIntensityProfile(this.graphicIntensity);
    mesh.count = Math.max(8, Math.round(count * giLeaves.leafDensity));

    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const rot = new Float32Array(count * 3);
    const palette = [0xd97706, 0xb45309, 0xca8a04, 0x9a3412, 0x4d7c0f, 0x65a30d];
    const col = new THREE.Color();
    const anchor = this.cars[0] ?? this.trackData.samples[0];
    const ax = anchor ? anchor.x : 0;
    const ay = anchor ? anchor.y : 0;
    const az = anchor ? anchor.z : 0;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      pos[idx] = ax + (Math.random() - 0.5) * 90;
      pos[idx + 1] = ay + 0.4 + Math.random() * 6.5;
      pos[idx + 2] = az + (Math.random() - 0.5) * 90;
      vel[idx] = (Math.random() - 0.5) * 1.4;
      vel[idx + 1] = -0.35 - Math.random() * 0.65;
      vel[idx + 2] = (Math.random() - 0.5) * 1.4;
      rot[idx] = Math.random() * Math.PI * 2;
      rot[idx + 1] = Math.random() * Math.PI * 2;
      rot[idx + 2] = Math.random() * Math.PI * 2;
      col.setHex(palette[i % palette.length]);
      mesh.setColorAt(i, col);
      this.leafDummy.position.set(pos[idx], pos[idx + 1], pos[idx + 2]);
      this.leafDummy.rotation.set(rot[idx], rot[idx + 1], rot[idx + 2]);
      const sc = 0.72 + Math.random() * 0.7;
      this.leafDummy.scale.set(sc, sc, sc);
      this.leafDummy.updateMatrix();
      mesh.setMatrixAt(i, this.leafDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();

    this.leafMesh = mesh;
    this.leafPos = pos;
    this.leafVel = vel;
    this.leafRot = rot;
    this.scene.add(mesh);
  }

  private buildRacingLine(): void {
    const samples = this.trackData.samples;
    const n = samples.length;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const halfLine = 0.42;
    const col = new THREE.Color();

    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      // Color-coded speed guide: green = full throttle, amber = caution, red = brake zone
      if (s.targetSpeed < 44) col.setHex(0xef4444);
      else if (s.targetSpeed < 66) col.setHex(0xf59e0b);
      else col.setHex(0x22c55e);

      positions.push(s.x - s.rx * halfLine, s.y + 0.045, s.z - s.rz * halfLine);
      positions.push(s.x + s.rx * halfLine, s.y + 0.045, s.z + s.rz * halfLine);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }

    for (let i = 0; i < n; i++) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.racingLineMesh = new THREE.Mesh(geo, mat);
    this.scene.add(this.racingLineMesh);
    this.racingLineProfile = computeRacingLineProfile(this.trackData.samples, 0);
    if (!this.safetyCarRig) {
      this.safetyCarRig = buildSafetyCarMesh();
      this.safetyCarRig.root.visible = false;
      this.scene.add(this.safetyCarRig.root);
    }
  }

  private updateRacingLineVisibility(): void {
    if (this.racingLineMesh) {
      const enabled = this.config.racingLine !== undefined ? this.config.racingLine : this.config.assists === 'standard';
      this.racingLineMesh.visible = enabled && this.gameState !== 'title';
    }
  }

  public toggleGhost(): void {
    this.ghostEnabled = !this.ghostEnabled;
    if (this.ghostRig) {
      this.ghostRig.root.visible = this.ghostEnabled && Boolean(this.activeGhostLap) && this.gameState === 'playing';
    }
    this.pushHud(true);
  }

  private rebuildGhostRig(): void {
    if (this.ghostRig) {
      this.scene.remove(this.ghostRig.root);
      this.ghostDisposeStyle?.();
      this.ghostDisposeStyle = null;
      this.ghostRig.dispose();
      this.ghostRig = null;
    }
    if (!this.activeGhostLap || this.gameState === 'title') return;
    const ghostTeam = TEAMS.find((t) => t.id === this.activeGhostLap?.teamId) ?? TEAMS[0];
    this.ghostRig = buildF1CarMesh(ghostTeam, 'soft', this.sharedAssets, false, false);
    this.ghostDisposeStyle = applyGhostHologramStyle(this.ghostRig);
    this.ghostRig.root.visible = this.ghostEnabled && this.gameState === 'playing';
    this.scene.add(this.ghostRig.root);
  }

  private buildRain(): void {
    const count = 1100;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 96;
      positions[i * 3 + 1] = Math.random() * 42;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 96;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (!this.rainTex) this.rainTex = createRainStreakTexture();
    const mat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      map: this.rainTex,
      size: 1.55,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.frustumCulled = false;
    this.baseRainCount = count;
    const giRain = getGraphicIntensityProfile(this.graphicIntensity);
    geo.setDrawRange(0, Math.max(120, Math.round(count * giRain.rainDensity)));
    this.scene.add(this.rainPoints);
  }

  public setGraphicIntensity(level: GraphicIntensity): void {
    const clamped = clampGraphicIntensity(level);
    this.config.graphicIntensity = clamped;
    this.applyGraphicIntensity(clamped);
  }

  private applyGraphicIntensity(level: GraphicIntensity): void {
    this.graphicIntensity = clampGraphicIntensity(level);
    const gi = getGraphicIntensityProfile(this.graphicIntensity);

    this.maxAniso = Math.max(1, Math.min(this.gpuMaxAniso, gi.maxAnisotropy));
    this.sharedAssets.maxAnisotropy = this.maxAniso;

    const targetPr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, gi.maxPixelRatio);
    if (Math.abs(this.renderer.getPixelRatio() - targetPr) > 0.01) {
      this.renderer.setPixelRatio(targetPr);
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
      if (this.photoDofPass) {
        this.photoDofPass.setSize(Math.floor(w * targetPr), Math.floor(h * targetPr));
      }
    }

    if (!this.isSoftwareGl) {
      const nextShadowType = gi.useSoftShadow ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      if (this.renderer.shadowMap.type !== nextShadowType) {
        this.renderer.shadowMap.type = nextShadowType;
      }
      if (
        this.sunLight.shadow.mapSize.x !== gi.shadowMapSize ||
        this.sunLight.shadow.mapSize.y !== gi.shadowMapSize
      ) {
        this.sunLight.shadow.mapSize.set(gi.shadowMapSize, gi.shadowMapSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.shadow.radius = gi.shadowRadius;
      const d = gi.shadowFrustumHalf;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();

      if (this.garageShowroom) {
        this.garageShowroom.setShadowQuality(gi.garageShadowMapSize, gi.shadowRadius, false);
      }
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.builtTrack?.skyUniforms) {
      if (this.builtTrack.skyUniforms.cloudSteps) {
        this.builtTrack.skyUniforms.cloudSteps.value = this.isSoftwareGl ? 4 : gi.cloudSteps;
      }
      if (this.builtTrack.skyUniforms.cloudQuality) {
        this.builtTrack.skyUniforms.cloudQuality.value = this.isSoftwareGl ? 0 : gi.cloudQuality;
      }
    }

    if (this.leafMesh && this.baseLeafCount > 0) {
      this.leafMesh.count = Math.max(8, Math.round(this.baseLeafCount * gi.leafDensity));
    }
    if (this.rainPoints && this.baseRainCount > 0) {
      this.rainPoints.geometry.setDrawRange(
        0,
        Math.max(120, Math.round(this.baseRainCount * gi.rainDensity))
      );
    }
  }

  private buildTireSpray(): void {
    const count = 320;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this.sprayVel = new Float32Array(count * 3);
    this.sprayAge = new Float32Array(count);
    this.sprayLife = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 1] = -80;
      colors[i * 3] = 0.85;
      colors[i * 3 + 1] = 0.91;
      colors[i * 3 + 2] = 0.97;
      this.sprayAge[i] = 10;
      this.sprayLife[i] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!this.sprayTex) this.sprayTex = createSprayMistTexture();
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.sprayTex,
      size: 1.95,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.tireSprayPoints = new THREE.Points(geo, mat);
    this.tireSprayPoints.frustumCulled = false;
    this.sprayCursor = 0;
    this.scene.add(this.tireSprayPoints);
  }

  private buildSparks(): void {
    const count = 280;
    const geo = new THREE.BoxGeometry(0.026, 0.02, 0.52);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    this.sparkPos = new Float32Array(count * 3);
    this.sparkVel = new Float32Array(count * 3);
    this.sparkAge = new Float32Array(count);
    this.sparkLife = new Float32Array(count);
    this.sparkFloorY = new Float32Array(count);
    this.sparkDummy.position.set(0, -100, 0);
    this.sparkDummy.scale.set(0, 0, 0);
    this.sparkDummy.updateMatrix();
    this.sparkColor.setHex(0xffbe55);
    for (let i = 0; i < count; i++) {
      this.sparkPos[i * 3 + 1] = -100;
      this.sparkAge[i] = 10;
      this.sparkLife[i] = 0.25;
      mesh.setMatrixAt(i, this.sparkDummy.matrix);
      mesh.setColorAt(i, this.sparkColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.sparkMesh = mesh;
    this.sparkCursor = 0;
    this.cornerSparkAccum.clear();
    this.cornerSparkGlowAlpha = 0;
    this.scene.add(mesh);

    // Lightweight additive ground-bounce flash quad directly beneath loaded front wing floor
    if (!this.cornerSparkGlowTex) {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
        g.addColorStop(0.0, 'rgba(255, 250, 224, 1.0)');
        g.addColorStop(0.28, 'rgba(255, 196, 68, 0.72)');
        g.addColorStop(0.62, 'rgba(255, 110, 24, 0.26)');
        g.addColorStop(1.0, 'rgba(255, 70, 0, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.cornerSparkGlowTex = tex;
    }
    const glowGeo = new THREE.PlaneGeometry(1.15, 2.2);
    glowGeo.rotateX(-Math.PI / 2);
    const glowMat = new THREE.MeshBasicMaterial({
      map: this.cornerSparkGlowTex,
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      toneMapped: false,
    });
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.visible = false;
    glowMesh.frustumCulled = false;
    this.cornerSparkGlowMesh = glowMesh;
    this.scene.add(glowMesh);
  }

  private emitSparkBurst(
    x: number,
    y: number,
    z: number,
    heading: number,
    speed: number,
    count: number,
    spread = 2.8,
    upBoost = 1.6,
    outwardBias = 0,
    floorYOverride?: number
  ): void {
    if (!this.sparkMesh || !this.sparkPos || !this.sparkVel || !this.sparkAge || !this.sparkLife || !this.sparkFloorY) {
      return;
    }
    const maxCount = this.sparkAge.length;
    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);
    const rightX = -cosH;
    const rightZ = sinH;
    const baseBack = Math.max(9.5, speed * 0.36);
    const floorY = floorYOverride !== undefined ? floorYOverride : y;

    for (let k = 0; k < count; k++) {
      const i = this.sparkCursor % maxCount;
      this.sparkCursor += 1;
      const idx = i * 3;
      const latJitter = (Math.random() - 0.5) * 0.28;
      this.sparkPos[idx] = x + rightX * latJitter;
      this.sparkPos[idx + 1] = y + 0.02 + Math.random() * 0.05;
      this.sparkPos[idx + 2] = z + rightZ * latJitter;

      const back = baseBack * (0.68 + Math.random() * 0.72);
      const lat = outwardBias * (0.55 + Math.random() * 0.85) + (Math.random() - 0.5) * spread;
      this.sparkVel[idx] = -sinH * back + rightX * lat;
      this.sparkVel[idx + 1] = upBoost * (0.45 + Math.random() * 1.25);
      this.sparkVel[idx + 2] = -cosH * back + rightZ * lat;

      this.sparkAge[i] = 0;
      this.sparkLife[i] = 0.18 + Math.random() * 0.26;
      this.sparkFloorY[i] = floorY;

      // Titanium sparks transition incandescent white-gold -> bright gold -> amber-orange -> ember
      const hot = Math.random();
      if (hot > 0.62) this.sparkColor.setHex(0xfffbe8);
      else if (hot > 0.32) this.sparkColor.setHex(0xffcc4a);
      else if (hot > 0.1) this.sparkColor.setHex(0xff731a);
      else this.sparkColor.setHex(0xff4408);
      this.sparkMesh.setColorAt(i, this.sparkColor);
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  private ensureTrackLightTextures(): void {
    if (!this.trackLightConeTex) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 128;
      const ctx = c.getContext('2d');
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0.0, 'rgba(255,255,255,0.92)');
        g.addColorStop(0.24, 'rgba(255,255,255,0.42)');
        g.addColorStop(0.75, 'rgba(255,255,255,0.09)');
        g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 128);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.trackLightConeTex = tex;
    }
    if (!this.trackLightPoolTex) {
      const s = 128;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const ctx = c.getContext('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
        g.addColorStop(0.0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.52)');
        g.addColorStop(0.72, 'rgba(255,255,255,0.16)');
        g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.trackLightPoolTex = tex;
    }
    if (!this.trackLightLedTex) {
      const w = 128;
      const h = 64;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0b1220';
        ctx.fillRect(0, 0, w, h);
        const cols = 4;
        const rows = 2;
        const padX = 8;
        const padY = 7;
        const cellW = (w - padX * (cols + 1)) / cols;
        const cellH = (h - padY * (rows + 1)) / rows;
        for (let r = 0; r < rows; r++) {
          for (let col = 0; col < cols; col++) {
            const x = padX + col * (cellW + padX);
            const y = padY + r * (cellH + padY);
            const gx = x + cellW * 0.5;
            const gy = y + cellH * 0.5;
            const rg = ctx.createRadialGradient(gx, gy, 2, gx, gy, Math.max(cellW, cellH) * 0.65);
            rg.addColorStop(0.0, 'rgba(255,255,255,1)');
            rg.addColorStop(0.55, 'rgba(242,248,255,0.92)');
            rg.addColorStop(1.0, 'rgba(180,205,235,0.35)');
            ctx.fillStyle = rg;
            ctx.fillRect(x, y, cellW, cellH);
          }
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.trackLightLedTex = tex;
    }
  }

  private buildTrackLights(): void {
    this.ensureTrackLightTextures();
    const group = new THREE.Group();
    const samples = this.trackData.samples;
    const isSingapore = this.trackData.circuit.id === 'singapore';
    const maxFixtures = this.trackData.circuit.id.startsWith('nurburgring_') ? 42 : 30;
    const fixtures = computeTrackLightFixtures(
      samples,
      this.trackData.circuit.trackWidth,
      this.trackData.circuit.runoffWidth,
      maxFixtures
    );
    this.trackLightFixtures = fixtures;

    // 3 roaming dynamic PointLights that track the nearest gantries around the player car
    // (capped at 3 so PBR shader performance stays fast on desktop, mobile, and software WebGL)
    this.trackLightDynamicLights = [];
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xf4f9ff, 0, 80, 1.45);
      const f = fixtures[i % Math.max(1, fixtures.length)];
      if (f) pl.position.set(f.lampX, f.lampY - 0.5, f.lampZ);
      this.trackLightDynamicLights.push(pl);
      group.add(pl);
    }

    const lampMat = new THREE.MeshBasicMaterial({
      color: 0x334155,
      map: this.trackLightLedTex,
      toneMapped: false,
    });
    // Soft Fresnel edge-fading volumetric frustum shader (eliminates hard triangle beam edges)
    const coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xeef6ff) },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          #else
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vNormalView = normalize(normalMatrix * normal);
          #endif
          vViewPos = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float edge = abs(dot(normalize(vNormalView), normalize(vViewPos)));
          float edgeFade = pow(clamp(edge, 0.0, 1.0), 2.15);
          // vUv.y = 1.0 at lamp head, 0.0 at tarmac
          float vertical = pow(clamp(vUv.y, 0.0, 1.0), 1.65) * smoothstep(1.0, 0.88, vUv.y);
          float alpha = uOpacity * edgeFade * vertical;
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0xfff5e0,
      map: this.trackLightPoolTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      toneMapped: false,
    });
    const stripMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      toneMapped: false,
    });
    this.trackLightLampMat = lampMat;
    this.trackLightConeMat = coneMat;
    this.trackLightPoolMat = poolMat;
    this.trackLightStripMat = stripMat;

    const count = fixtures.length;
    if (count > 0) {
      const dummy = new THREE.Object3D();
      const targetPos = new THREE.Vector3();
      const armDir = new THREE.Vector3();
      const armQuat = new THREE.Quaternion();

      // Asphalt illumination pools (shown on ALL circuits when lights are on, including Singapore!)
      const poolGeo = new THREE.PlaneGeometry(21.0, 26.0);
      poolGeo.rotateX(-Math.PI / 2);
      const pools = new THREE.InstancedMesh(poolGeo, poolMat, count);
      pools.frustumCulled = false;

      // Soft truncated frustum beam cones starting at luminaire width (no sharp apex tip!)
      const coneGeo = new THREE.CylinderGeometry(1.15, 7.8, 12.2, 20, 1, true);
      coneGeo.translate(0, -6.1, 0);
      const cones = new THREE.InstancedMesh(coneGeo, coneMat, count);
      cones.frustumCulled = false;

      for (let i = 0; i < count; i++) {
        const f = fixtures[i];
        dummy.rotation.set(0, f.heading, 0);
        dummy.position.set(f.poolX, f.poolY + 0.04, f.poolZ);
        dummy.scale.set(f.isStartGrid ? 1.28 : 1, 1, f.isStartGrid ? 1.25 : 1);
        dummy.updateMatrix();
        pools.setMatrixAt(i, dummy.matrix);

        // Aim frustum smoothly from luminaire down onto the track light pool
        dummy.position.set(f.lampX, f.lampY - 0.16, f.lampZ);
        targetPos.set(f.poolX, f.poolY, f.poolZ);
        armDir.copy(targetPos).sub(dummy.position).normalize();
        armQuat.setFromUnitVectors(new THREE.Vector3(0, -1, 0), armDir);
        dummy.quaternion.copy(armQuat);
        dummy.scale.set(f.isStartGrid ? 1.15 : 1, 1.0, f.isStartGrid ? 1.15 : 1);
        dummy.updateMatrix();
        cones.setMatrixAt(i, dummy.matrix);
      }
      pools.instanceMatrix.needsUpdate = true;
      cones.instanceMatrix.needsUpdate = true;
      pools.computeBoundingSphere();
      cones.computeBoundingSphere();
      this.trackLightPoolsMesh = pools;
      this.trackLightConesMesh = cones;
      group.add(pools, cones);

      // Structural cantilevered F1 light towers (Singapore already builds its own bespoke gantries)
      if (!isSingapore) {
        const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, metalness: 0.08 });
        const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.72 });
        const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.65 });

        const plinths = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 0.72, 1.15), baseMat, count);
        const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 10.6, 8), steelMat, count);
        const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.2, 0.24), steelMat, count);
        const housings = new THREE.InstancedMesh(new THREE.BoxGeometry(1.06, 0.34, 3.6), housingMat, count);
        const lamps = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.92, 3.28), lampMat, count);

        const castTowerShadow = !this.isSoftwareGl;
        plinths.receiveShadow = true;
        poles.castShadow = castTowerShadow;
        arms.castShadow = castTowerShadow;
        housings.castShadow = castTowerShadow;

        for (let i = 0; i < count; i++) {
          const f = fixtures[i];

          dummy.quaternion.identity();
          dummy.rotation.set(0, f.heading, 0);
          dummy.position.set(f.baseX, f.baseY + 0.36, f.baseZ);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          plinths.setMatrixAt(i, dummy.matrix);

          dummy.position.set(f.baseX, f.baseY + 5.6, f.baseZ);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          poles.setMatrixAt(i, dummy.matrix);

          // Cantilevered boom arm connecting mast top (baseX, baseY + 10.7, baseZ) -> lamp (lampX, lampY, lampZ)
          const startX = f.baseX;
          const startY = f.baseY + 10.7;
          const startZ = f.baseZ;
          const dx = f.lampX - startX;
          const dy = f.lampY - startY;
          const dz = f.lampZ - startZ;
          const armLen = Math.hypot(dx, dy, dz);
          armDir.set(dx, dy, dz).normalize();
          armQuat.setFromUnitVectors(new THREE.Vector3(1, 0, 0), armDir);
          dummy.position.set((startX + f.lampX) * 0.5, (startY + f.lampY) * 0.5, (startZ + f.lampZ) * 0.5);
          dummy.quaternion.copy(armQuat);
          dummy.scale.set(armLen, 1, 1);
          dummy.updateMatrix();
          arms.setMatrixAt(i, dummy.matrix);

          // Sleek tilted luminaire head aiming gently inward toward track centerline
          dummy.position.set(f.lampX, f.lampY, f.lampZ);
          dummy.rotation.set(0, f.heading, f.side * 0.28);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          housings.setMatrixAt(i, dummy.matrix);

          // Recessed multi-pod LED grille facing straight downward along the tilted housing
          dummy.translateY(-0.18);
          dummy.rotateX(Math.PI / 2);
          dummy.updateMatrix();
          lamps.setMatrixAt(i, dummy.matrix);
        }
        for (const m of [plinths, poles, arms, housings, lamps]) {
          m.instanceMatrix.needsUpdate = true;
          m.computeBoundingSphere();
        }
        group.add(plinths, poles, arms, housings, lamps);

        // Subtle barrier safety LED strips that glow brightly at night/sunset
        const barrierNeonDist = this.trackData.circuit.trackWidth * 0.5 + this.trackData.circuit.runoffWidth + 0.42;
        const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.2, 16), stripMat, count * 2);
        let sIdx = 0;
        dummy.quaternion.identity();
        dummy.scale.set(1, 1, 1);
        for (let i = 0; i < count; i++) {
          const f = fixtures[i];
          if (f.isStartGrid && i === 1) continue; // avoid duplicating strips at paired start gantry
          for (const sSide of [-1, 1]) {
            dummy.rotation.set(0, f.heading, 0);
            dummy.position.set(
              f.x + f.rx * barrierNeonDist * sSide,
              f.y + 1.06,
              f.z + f.rz * barrierNeonDist * sSide
            );
            dummy.updateMatrix();
            strips.setMatrixAt(sIdx++, dummy.matrix);
          }
        }
        strips.count = sIdx;
        strips.instanceMatrix.needsUpdate = true;
        strips.computeBoundingSphere();
        this.trackLightStripsMesh = strips;
        group.add(strips);
      }
    }

    this.nightLightsGroup = group;
    this.scene.add(group);
  }

  private updateTrackLightAppearance(effTod: TimeOfDay, isNight: boolean, isWet: boolean): void {
    const profile = computeTrackLightProfile({
      timeOfDay: effTod,
      isNight,
      weather: isWet ? 'wet' : this.config.weather,
      wetness: this.config.dynamicWeather ? this.currentWetness : isWet ? 1 : 0,
      cloudCover: this.config.dynamicWeather ? this.currentCloudCover : this.config.weather === 'overcast' ? 0.85 : isWet ? 1 : 0.14,
      neonTheme: this.config.story?.neonTheme ?? (this.config.circuitId === 'singapore' ? 'singapore' : 'jeddah'),
    });
    this.currentTrackLightProfile = profile;

    if (this.trackLightLampMat) {
      if (profile.lightsOn > 0.08) {
        this.trackLightLampMat.color.setHex(profile.lampColorHex).multiplyScalar(0.55 + profile.lightsOn * 0.65);
      } else {
        this.trackLightLampMat.color.setHex(0x334155);
      }
    }
    if (this.trackLightConeMat) {
      this.trackLightConeMat.uniforms.uColor.value.setHex(profile.lampColorHex);
      this.trackLightConeMat.uniforms.uOpacity.value = profile.coneOpacity;
    }
    if (this.trackLightConesMesh) {
      this.trackLightConesMesh.visible = profile.coneOpacity > 0.01;
    }
    if (this.trackLightPoolMat) {
      this.trackLightPoolMat.color.setHex(profile.poolColorHex);
      this.trackLightPoolMat.opacity = profile.poolOpacity;
    }
    if (this.trackLightPoolsMesh) {
      this.trackLightPoolsMesh.visible = profile.poolOpacity > 0.01;
    }
    if (this.trackLightStripMat) {
      this.trackLightStripMat.color.setHex(profile.accentHex);
      this.trackLightStripMat.opacity = profile.barrierNeonOpacity;
    }
    if (this.trackLightStripsMesh) {
      this.trackLightStripsMesh.visible = profile.barrierNeonOpacity > 0.01;
    }
    for (const pl of this.trackLightDynamicLights) {
      pl.color.setHex(profile.lampColorHex);
      pl.intensity = profile.dynamicLightIntensity;
      pl.distance = profile.dynamicLightDistance;
    }
  }

  private rebuildCars(): void {
    for (const rig of this.carRigs.values()) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.carRigs.clear();
    for (const refl of this.wetTailReflections.values()) {
      this.scene.remove(refl);
      refl.geometry.dispose();
      (refl.material as THREE.Material).dispose();
    }
    this.wetTailReflections.clear();
    this.exhaustState.clear();
    this.cars = [];

    const playerTeam = this.getResolvedPlayerTeam();
    const [minSkill, maxSkill] = getDifficultySkillRange(this.config.difficulty);

    const story = this.config.story;
    const gridSize = this.config.mode === 'timetrial' || this.config.qualifyingMode ? 1 : 8;
    const lockedRivals = this.config.opponentTeamIds
      ?.map((id) => TEAMS.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t && t.id !== playerTeam.id));
    const otherTeams =
      lockedRivals && lockedRivals.length >= gridSize - 1
        ? lockedRivals
        : TEAMS.filter((t) => t.id !== playerTeam.id && (!story || t.id !== 'valkyrie'));

    // Put player at earned qualifying slot, story-specified slot, or default P4 for immediate battles!
    const playerSlot =
      gridSize === 1
        ? 0
        : this.config.gridSlotOverride !== undefined
          ? Math.max(0, Math.min(gridSize - 1, this.config.gridSlotOverride))
          : story?.playerGridSlot !== undefined
            ? Math.max(0, Math.min(gridSize - 1, story.playerGridSlot))
            : 3;

    // Dedicated story rival car specs (Julian Vance twin Valkyrie #18 & Viktor Kroll Apex Racing #1)
    const julianLivery = story
      ? {
          ...playerTeam,
          id: 'julian_valkyrie',
          name: 'Valkyrie GP',
          code: 'VLK',
          primary: '#1b2029',
          secondary: '#11161f',
          accent: '#f59e0b',
          helmet: '#f59e0b',
          number: 18,
          driverName: 'Julian Vance',
          driverCode: 'VAN',
        }
      : null;

    const viktorLivery = story
      ? {
          id: 'viktor_apex',
          name: 'Apex Racing',
          code: 'APX',
          primary: '#141418',
          secondary: '#7f1d1d',
          accent: '#ef4444',
          wing: '#0c0d11',
          helmet: '#facc15',
          visor: '#ef4444',
          number: 1,
          driverName: 'Viktor Kroll',
          driverCode: 'KRO',
          metallic: 0.55,
          roughness: 0.24,
        }
      : null;

    // Place Viktor Kroll & Julian Vance into distinct high-profile AI slots
    const aiSlots = Array.from({ length: gridSize }, (_, i) => i).filter((i) => i !== playerSlot);
    const viktorSlot = story ? aiSlots[0] : -1;
    const julianSlot = story ? aiSlots[Math.min(1, aiSlots.length - 1)] : -1;
    let aiIdx = 0;

    for (let slot = 0; slot < gridSize; slot++) {
      const isPlayer = slot === playerSlot;
      const isViktor = story && slot === viktorSlot && viktorLivery;
      const isJulian = story && slot === julianSlot && julianLivery;
      const team = isPlayer
        ? playerTeam
        : isViktor
          ? viktorLivery
          : isJulian
            ? julianLivery
            : otherTeams[aiIdx++ % otherTeams.length];

      const skillAlpha = 1 - slot / Math.max(1, gridSize - 1);
      const aiSkill = minSkill + skillAlpha * (maxSkill - minSkill);
      const displayDriverName = isPlayer
        ? story
          ? `${story.playerUsername} (You)`
          : `${team.driverName} (You)`
        : team.driverName;
      const displayCode =
        isPlayer && story
          ? story.playerUsername.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'ROK'
          : team.driverCode;

      const car = createCarAtGrid(this.trackData, slot, {
        id: isPlayer ? 'player' : isViktor ? 'story_viktor' : isJulian ? 'story_julian' : `ai_${slot}`,
        isPlayer,
        teamId: team.id,
        driverName: displayDriverName,
        driverCode: displayCode,
        teamCode: team.code,
        color: isPlayer && story ? '#00e5ff' : isJulian ? '#f59e0b' : isViktor ? '#ef4444' : team.primary,
        compound: isPlayer ? this.config.compound : slot % 3 === 0 ? 'soft' : slot % 3 === 1 ? 'medium' : 'hard',
        aiSkill: isViktor ? Math.min(1.06, aiSkill + 0.025) : isJulian ? Math.min(1.04, aiSkill + 0.015) : aiSkill,
      });
      this.cars.push(car);

      const rig = buildF1CarMesh(team, car.compound, this.sharedAssets, !this.isSoftwareGl && isPlayer, isPlayer);
      this.carRigs.set(car.id, rig);
      this.scene.add(rig.root);

      // Elongated crimson wet-tarmac rain light reflection behind every car
      if (!this.wetGlowTex) this.wetGlowTex = createWetGlowTexture();
      const reflGeo = new THREE.PlaneGeometry(1.75, 5.8);
      reflGeo.rotateX(-Math.PI / 2);
      const reflMat = new THREE.MeshBasicMaterial({
        color: 0xff2a24,
        map: this.wetGlowTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
      const reflMesh = new THREE.Mesh(reflGeo, reflMat);
      reflMesh.visible = false;
      this.wetTailReflections.set(car.id, reflMesh);
      this.scene.add(reflMesh);

      this.syncCarRig(car, rig, 0.016);
    }
  }

  private syncCarRig(car: CarState, rig: CarMeshRig, dt: number): void {
    rig.root.position.set(car.x, car.y, car.z);
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.set(car.groundPitch, car.heading, car.groundRoll);
    rig.bodyGroup.rotation.z = car.bodyRoll;
    rig.bodyGroup.rotation.x = car.bodyPitch;

    for (const fw of rig.frontWheels) {
      fw.rotation.y = -car.steerAngle;
    }
    for (const w of rig.allWheelRolls) {
      w.rotation.x = car.wheelSpin;
    }

    // Smoothly hinge DRS upper flap open when DRS is active!
    const targetFlap = car.drsActive ? 0.14 : -0.3;
    rig.drsFlap.rotation.x += (targetFlap - rig.drsFlap.rotation.x) * Math.min(1, dt * 14);

    // Interactive cockpit steering wheel rotation & 7-LED RPM shift light bar!
    if (rig.steeringWheelGroup) {
      rig.steeringWheelGroup.rotation.z = car.steerAngle * 2.1;
    }
    if (rig.shiftLedMats && rig.shiftLedMats.length === 7) {
      const litCount = Math.round(Math.max(0, Math.min(1, (car.rpm - 0.5) / 0.45)) * 7);
      const flash = car.rpm > 0.94 && Math.floor(performance.now() / 65) % 2 === 0;
      for (let i = 0; i < 7; i++) {
        const active = flash || i < litCount;
        const baseHex = i < 2 ? 0x22c55e : i < 5 ? 0xef4444 : 0x38bdf8;
        rig.shiftLedMats[i].color.setHex(active ? baseHex : 0x161b26);
      }
    }
    // Glowing heated carbon-ceramic brake discs under heavy braking!
    if (rig.brakeGlowMat) {
      const brakeLoad = car.isLockingUp ? 1.0 : Math.max(0, Math.min(1, (this.exhaustState.get(car.id)?.throttle ?? 0) < 0.1 && car.speed > 24 ? 0.45 : 0));
      const targetGlow = car.isLockingUp ? 1.0 : this.config.mode === 'race' && car.isPlayer && (this.keys.has('ArrowDown') || this.keys.has('KeyS') || this.touchInput.brake > 0.2) && car.speed > 18 ? Math.max(0.55, this.touchInput.brake) : brakeLoad * 0.35;
      rig.brakeGlowMat.emissiveIntensity += (targetGlow * 3.8 - rig.brakeGlowMat.emissiveIntensity) * Math.min(1, dt * 10);
      rig.brakeGlowMat.opacity = Math.min(0.88, rig.brakeGlowMat.emissiveIntensity * 0.24);
    }

    // Hide rival cars on the Main Menu so the sunset close-up stays a clean solo movie-poster hero shot
    rig.root.visible = this.gameState !== 'title' || car.isPlayer;

    // Reactive primary & secondary ground shadows driven by active sun + nearest overhead track lights
    if (rig.root.visible) {
      const nearestForCar =
        this.currentTrackLightProfile.lightsOn > 0.05 && this.trackLightFixtures.length > 0
          ? selectNearestTrackLights(this.trackLightFixtures, car.x, car.y, car.z, 2)
          : [];
      const rs = computeReactiveCarShadow(
        car.x,
        car.y,
        car.z,
        car.heading,
        this.currentActiveSunPos,
        this.currentTrackLightProfile.lightsOn,
        this.currentTrackLightProfile.shadowStrength,
        nearestForCar
      );
      const damp = Math.min(1, dt * 14);
      rig.shadowMesh.visible = true;
      rig.shadowMesh.position.x += (rs.offsetX - rig.shadowMesh.position.x) * damp;
      rig.shadowMesh.position.z += (0.08 + rs.offsetZ - rig.shadowMesh.position.z) * damp;
      rig.shadowMesh.scale.x += (rs.scaleX - rig.shadowMesh.scale.x) * damp;
      rig.shadowMesh.scale.y += (rs.scaleZ - rig.shadowMesh.scale.y) * damp;
      rig.shadowMesh.rotation.z = rs.yaw;
      rig.shadowMat.opacity += (rs.opacity - rig.shadowMat.opacity) * damp;

      if (rs.secondaryActive && rs.secondaryOpacity > 0.03) {
        rig.secondaryShadowMesh.visible = true;
        rig.secondaryShadowMesh.position.x += (rs.secondaryOffsetX - rig.secondaryShadowMesh.position.x) * damp;
        rig.secondaryShadowMesh.position.z += (0.08 + rs.secondaryOffsetZ - rig.secondaryShadowMesh.position.z) * damp;
        rig.secondaryShadowMesh.scale.x += (rs.secondaryScaleX - rig.secondaryShadowMesh.scale.x) * damp;
        rig.secondaryShadowMesh.scale.y += (rs.secondaryScaleZ - rig.secondaryShadowMesh.scale.y) * damp;
        rig.secondaryShadowMesh.rotation.z = rs.secondaryYaw;
        rig.secondaryShadowMat.opacity += (rs.secondaryOpacity - rig.secondaryShadowMat.opacity) * damp;
      } else {
        rig.secondaryShadowMat.opacity += (0 - rig.secondaryShadowMat.opacity) * damp;
        if (rig.secondaryShadowMat.opacity < 0.015) rig.secondaryShadowMesh.visible = false;
      }
    }

    // Rain / ERS / cinematic menu glowing crimson taillight
    const isWet = this.config.weather === 'wet' || this.currentWetness >= 0.3;
    let tailGlowIntensity = 0.25;
    if (this.gameState === 'title' && car.isPlayer) {
      rig.rainLightMat.emissiveIntensity = 8.0;
      rig.rainLightMat.toneMapped = false;
      tailGlowIntensity = 1.0;
    } else {
      rig.rainLightMat.toneMapped = true;
      const flash = isWet || car.ersActive || car.speed < 2 || car.isLockingUp;
      const pulse = Math.sin(performance.now() * 0.02 + car.trackIdx * 0.7) > 0;
      tailGlowIntensity = flash ? (pulse ? (isWet ? 4.2 : 2.8) : 0.65) : car.ersActive ? 1.8 : 0.25;
      rig.rainLightMat.emissiveIntensity = tailGlowIntensity;
    }

    // Subtle visual yaw shudder when front wheels lock up under heavy wet braking
    if (car.isLockingUp) {
      rig.bodyGroup.rotation.y = Math.sin(performance.now() * 0.045) * 0.025;
    } else {
      rig.bodyGroup.rotation.y *= 0.85;
    }

    // Shimmering red rain-light smear cast onto soaked wet asphalt behind the car
    const refl = this.wetTailReflections.get(car.id);
    if (refl) {
      const showRefl = isWet && this.gameState !== 'title';
      refl.visible = showRefl;
      if (showRefl) {
        const backX = car.x - Math.sin(car.heading) * 4.2;
        const backZ = car.z - Math.cos(car.heading) * 4.2;
        refl.position.set(backX, car.y + 0.04, backZ);
        refl.rotation.order = 'YXZ';
        refl.rotation.set(car.groundPitch, car.heading, car.groundRoll);
        (refl.material as THREE.MeshBasicMaterial).opacity = Math.min(
          0.55,
          (tailGlowIntensity / 4.2) * (0.34 + this.rainIntensity * 0.2)
        );
      }
    }

    // Realistic F1 exhaust thermodynamics: manifold glow + upshift/overrun afterfire pops + heat haze
    let ex = this.exhaustState.get(car.id);
    if (!ex) {
      ex = { prevGear: car.gear, prevThrottle: 0, throttle: 0, popTimer: 0, popIntensity: 0, heat: 0 };
      this.exhaustState.set(car.id, ex);
    }
    const throttle = ex.throttle;
    const load = Math.max(0, Math.min(1, throttle * 0.72 + Math.max(0, car.rpm - 0.35) * 0.52));
    const targetHeat = this.gameState === 'title' ? 0.14 : load * (car.ersActive ? 1.15 : 1.0);
    ex.heat += (targetHeat - ex.heat) * Math.min(1, dt * (targetHeat > ex.heat ? 1.8 : 0.75));

    // Trigger crisp blue-orange flame bursts on upshift ignition cut, downshift blips & lift-off overrun
    if (this.gameState !== 'title') {
      const upshift = car.gear > ex.prevGear && car.gear >= 2 && car.speed > 18;
      const downshift = car.gear < ex.prevGear && car.gear >= 1 && car.rpm > 0.42 && car.speed > 16;
      const hardLift = ex.prevThrottle > 0.65 && throttle < 0.18 && car.rpm > 0.56;
      const overrunPop = throttle < 0.1 && car.rpm > 0.62 && car.speed > 26 && Math.random() < dt * 7.5;
      if (upshift) {
        ex.popTimer = 0.095;
        ex.popIntensity = 0.96;
      } else if (downshift) {
        ex.popTimer = 0.075;
        ex.popIntensity = 0.78;
      } else if (hardLift || overrunPop) {
        ex.popTimer = 0.06 + Math.random() * 0.045;
        ex.popIntensity = 0.58 + Math.random() * 0.36;
      }
    }
    ex.prevGear = car.gear;
    ex.prevThrottle = throttle;
    if (ex.popTimer > 0) ex.popTimer = Math.max(0, ex.popTimer - dt);

    // Subtle glowing inner exhaust manifold ring (cherry -> bright orange when hot)
    const glowAmt = Math.max(0, Math.min(1, (ex.heat - 0.34) * 1.4 + (ex.popTimer > 0 ? 0.45 : 0)));
    rig.exhaustGlowMat.opacity = glowAmt * 0.85;
    rig.exhaustGlowMat.color.setRGB(
      1.0,
      Math.min(1, 0.22 + glowAmt * 0.48),
      Math.min(1, 0.03 + (ex.popTimer > 0 ? 0.35 : 0))
    );

    if (ex.popTimer > 0) {
      const pNorm = Math.min(1, ex.popTimer / 0.085);
      const flick = 0.8 + Math.random() * 0.42;
      const lenScale = (0.48 + pNorm * 0.88) * ex.popIntensity * flick;
      const wScale = 0.75 + pNorm * 0.35;
      rig.exhaustFlameGroup.visible = true;
      rig.exhaustFlameGroup.scale.set(wScale, wScale, lenScale);
    } else {
      rig.exhaustFlameGroup.visible = false;
    }

    // Translucent warm exhaust heat shimmer under heavy acceleration
    const hazeAlpha = this.gameState === 'title' ? 0 : Math.min(0.085, throttle * (car.speed / 120) * 0.08);
    rig.exhaustHeatMat.opacity = hazeAlpha;
  }

  private readPlayerInput(): CarInput {
    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const drs = this.keys.has('Space');
    const ers = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyE');

    const keySteer = (right ? 1 : 0) - (left ? 1 : 0);
    return {
      throttle: up ? 1 : this.touchInput.throttle,
      brake: down ? 1 : this.touchInput.brake,
      steer: keySteer !== 0 ? keySteer : this.touchInput.steer,
      drs: drs || this.touchInput.drs,
      ers: ers || this.touchInput.ers,
    };
  }

  private computeSlipstream(car: CarState): number {
    if (this.cars.length < 2 || car.speed < 28) return 0;
    const sinH = Math.sin(car.heading);
    const cosH = Math.cos(car.heading);
    let best = 0;
    for (const other of this.cars) {
      if (other.id === car.id) continue;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 4 && dist < 26) {
        const ahead = dx * sinH + dz * cosH;
        if (ahead > 4) {
          const lateral = Math.abs(-dx * cosH + dz * sinH);
          if (lateral < 2.6) {
            best = Math.max(best, 1 - (dist - 4) / 22);
          }
        }
      }
    }
    return best;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.audio.unlock();

    if (this.gameState === 'title') {
      if (this.titleView === 'menu' && (code === 'Enter' || code === 'Space')) {
        if (this.callbacks.onRequestTitleView) {
          this.callbacks.onRequestTitleView('garage');
        } else {
          this.setTitleView('garage');
        }
      }
      return;
    }

    // Allow Space / Enter to skip the panoramic pre-race map/grid overview immediately
    if (
      this.gameState === 'playing' &&
      this.preRaceActive &&
      (this.preRacePhase === 'map' || this.preRacePhase === 'grid') &&
      (code === 'Space' || code === 'Enter')
    ) {
      this.skipPreRaceIntro();
      return;
    }

    if (this.gameState === 'photo') {
      if (code === 'Escape' || code === 'KeyP') {
        this.exitPhotoMode();
        return;
      }
      this.keys.add(code);
      return;
    }

    if (code === 'Escape') {
      if (this.gameState === 'playing' && this.pitOpen && this.pitPhase !== 'servicing') {
        this.togglePitMenu(false);
        return;
      }
      if (this.gameState === 'playing' || this.gameState === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyB' && this.gameState === 'playing' && !this.preRaceActive) {
      this.togglePitMenu();
      return;
    }

    if (code === 'KeyP') {
      if (this.gameState === 'playing' || this.gameState === 'paused') {
        this.enterPhotoMode();
      }
      return;
    }

    if (code === 'KeyC') {
      this.cycleCamera();
      return;
    }
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'KeyG' && this.gameState === 'playing') {
      this.toggleGhost();
      return;
    }
    if (code === 'KeyR' && this.gameState === 'playing') {
      this.resetPlayerToTrack();
      return;
    }

    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.photoDofPass) {
      const pr = this.renderer.getPixelRatio();
      this.photoDofPass.setSize(Math.floor(w * pr), Math.floor(h * pr));
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (sync && state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.gameState === 'playing') {
      if (this.preRaceActive) {
        this.preRaceElapsed += Math.max(0, Math.min(rawDt, 0.25) - dt);
      }
      if (this.pitPhase === 'servicing') {
        this.pitElapsedSec += Math.max(0, Math.min(rawDt, 0.25) - dt);
      }
      this.updateSimulation(dt, now);
    } else if (this.gameState === 'title') {
      this.showcaseAngle += dt * 0.24;
      this.audio.updateTelemetry(0, 0, 0, false, false);
    } else {
      this.audio.updateTelemetry(0, 0, 0, false, false);
    }

    // Dynamic mid-race weather progression + storm-front breathing
    const isDynamicRace = this.config.mode !== 'timetrial' && Boolean(this.config.dynamicWeather) && this.weatherTimeline.length > 0;
    const isWetMode = this.config.weather === 'wet';
    const isOvercastMode = this.config.weather === 'overcast';
    const biome = this.trackData.circuit.biome;
    const effTod = resolveEffectiveTimeOfDay(this.config.timeOfDay, biome.isNight, this.config.story?.atmosphere);
    const atm = getTimeOfDayAtmosphere(effTod, biome);
    const isNightTrack = atm.isNight;

    if (this.gameState !== 'photo' && isDynamicRace && this.gameState === 'playing') {
      this.weatherTime += dt;
      const leaderProgress = this.cars.reduce((m, c) => Math.max(m, c.maxProgress), 0);
      const raceProg = Math.max(0, Math.min(1, leaderProgress / Math.max(1, this.config.laps)));
      const dyn = evaluateDynamicWeather(this.weatherTimeline, raceProg);
      this.currentWetness += (dyn.wetness - this.currentWetness) * Math.min(1, dt * 0.55);
      this.currentCloudCover += (dyn.cloudCover - this.currentCloudCover) * Math.min(1, dt * 0.45);
      this.rainIntensity += (dyn.rainIntensity - this.rainIntensity) * Math.min(1, dt * 0.55);
      this.currentWeatherLabel = dyn.weatherLabel;
      this.currentForecastLabel = dyn.forecastLabel;
      this.sunbreakLevel = Math.max(0, (1 - this.currentCloudCover) * 0.45);

      if (this.builtTrack) {
        this.builtTrack.skyUniforms.time.value = this.weatherTime;
        this.builtTrack.skyUniforms.cloudOpacity.value = Math.max(atm.cloudOpacity, this.currentCloudCover * 0.72);
        this.builtTrack.skyUniforms.sunbreak.value = isNightTrack ? 0 : this.sunbreakLevel;
        if (!isNightTrack) {
          this.builtTrack.skyUniforms.topColor.value
            .set(atm.skyTop)
            .lerp(_cOvercastTop, this.currentCloudCover * 0.85);
          this.builtTrack.skyUniforms.bottomColor.value
            .set(atm.skyHorizon)
            .lerp(_cOvercastHoriz, this.currentCloudCover * 0.8);
          this.builtTrack.skyUniforms.sunColor.value
            .set(atm.sunColor)
            .lerp(_cOvercastSun, this.currentCloudCover * 0.7);
        }
        // Smoothly darken & gloss asphalt as rain wets the racing surface
        if (this.builtTrack.roadMat) {
          const rm = this.builtTrack.roadMat;
          rm.roughness = 0.94 - this.currentWetness * 0.58;
          rm.metalness = 0.04 + this.currentWetness * 0.24;
          if ('clearcoat' in rm) {
            (rm as THREE.MeshPhysicalMaterial).clearcoat = this.currentWetness * 0.9;
          }
        }
      }
      if (!isNightTrack) {
        this.sunLight.intensity = atm.sunIntensity * (1.0 - this.currentCloudCover * 0.52);
        this.sunLight.color
          .set(atm.sunColor)
          .lerp(_cOvercastSun, this.currentCloudCover * 0.65);
        this.hemiLight.intensity = atm.hemiIntensity * (1.0 - this.currentCloudCover * 0.16);
        if (this.scene.fog && (this.scene.fog as THREE.FogExp2).isFogExp2) {
          const fog = this.scene.fog as THREE.FogExp2;
          fog.color.set(atm.fogColor).lerp(_cFogWet, this.currentWetness * 0.8);
          fog.density = atm.fogDensity * (1.0 + this.currentWetness * 0.58);
        }
      }
    } else if (this.gameState !== 'photo' && (isWetMode || isOvercastMode)) {
      this.weatherTime += dt;
      if (isWetMode) {
        const squall = 0.5 + 0.5 * Math.sin(this.weatherTime * 0.14);
        const sunWave = Math.max(0, Math.sin(this.weatherTime * 0.095 - 1.1));
        this.sunbreakLevel = sunWave * sunWave * 0.78;
        this.rainIntensity = Math.max(0.45, Math.min(1.0, 0.78 + squall * 0.24 - this.sunbreakLevel * 0.42));
        this.currentWetness = 0.92;
        this.currentWeatherLabel = 'Heavy Rain';
        this.currentForecastLabel = 'Wet track';

        if (this.builtTrack) {
          this.builtTrack.skyUniforms.time.value = this.weatherTime;
          this.builtTrack.skyUniforms.sunbreak.value = isNightTrack ? 0 : this.sunbreakLevel;
          if (!isNightTrack) {
            this.builtTrack.skyUniforms.cloudOpacity.value = 0.64 - this.sunbreakLevel * 0.24;
            this.builtTrack.skyUniforms.sunColor.value
              .set('#cbd5e1')
              .lerp(_cSunbreak, this.sunbreakLevel * 0.68);
          }
        }
        if (!isNightTrack) {
          this.sunLight.intensity = atm.sunIntensity * (0.42 + this.sunbreakLevel * 0.62);
          this.sunLight.color
            .set('#cbd5e1')
            .lerp(_cSunbreakLight, this.sunbreakLevel * 0.65);
          this.hemiLight.intensity = atm.hemiIntensity * (0.78 + this.sunbreakLevel * 0.26);
          if (this.scene.fog && (this.scene.fog as THREE.FogExp2).isFogExp2) {
            (this.scene.fog as THREE.FogExp2).density =
              atm.fogDensity * (1.72 - this.sunbreakLevel * 0.48);
          }
        }
      } else if (this.builtTrack) {
        this.rainIntensity = 0;
        this.currentWetness = 0.1;
        this.sunbreakLevel = 0;
        this.currentWeatherLabel = 'Overcast';
        this.currentForecastLabel = 'Steady';
        this.builtTrack.skyUniforms.time.value = this.weatherTime;
        this.builtTrack.skyUniforms.sunbreak.value = 0;
      }
    } else {
      this.rainIntensity = 0;
      this.currentWetness = 0;
      this.sunbreakLevel = 0;
      this.currentWeatherLabel = isNightTrack ? 'Night · Clear' : 'Clear';
      this.currentForecastLabel = 'Steady';
    }

    // Keep track lights synced dynamically with evolving weather & glide the 3 roaming PointLights to nearest towers
    if (this.gameState !== 'title' && this.config.dynamicWeather && this.config.mode !== 'timetrial') {
      this.updateTrackLightAppearance(effTod, isNightTrack, this.currentWetness > 0.18);
    }
    if (this.trackLightDynamicLights.length > 0 && this.trackLightFixtures.length > 0 && this.currentTrackLightProfile.lightsOn > 0.04) {
      const focusCar = this.cars.find((c) => c.isPlayer) ?? this.cars[0];
      if (focusCar) {
        const nearest = selectNearestTrackLights(
          this.trackLightFixtures,
          focusCar.x,
          focusCar.y,
          focusCar.z,
          this.trackLightDynamicLights.length
        );
        for (let i = 0; i < this.trackLightDynamicLights.length; i++) {
          const pl = this.trackLightDynamicLights[i];
          const fix = nearest[i];
          if (fix) {
            pl.position.set(fix.lampX, fix.lampY - 0.6, fix.lampZ);
            // Smooth distance fade so roaming lights never pop harshly when swapping to a new gantry
            const dist = Math.hypot(fix.lampX - focusCar.x, fix.lampZ - focusCar.z);
            const falloff = Math.max(0.25, Math.min(1, 1.25 - dist / 90));
            pl.intensity = this.currentTrackLightProfile.dynamicLightIntensity * falloff;
          }
        }
      }
    }

    // Update rain streaks & thick volumetric tire spray (visible whenever rainIntensity > 0.04!)
    if (this.rainPoints && this.gameState !== 'photo') {
      const showRain = this.rainIntensity > 0.04;
      this.rainPoints.visible = showRain;
      if (showRain) {
        const posAttr = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const fallSpeed = 32 + this.rainIntensity * 22;
        const playerCar = this.cars.find((c) => c.isPlayer);
        const windX = playerCar ? -Math.sin(playerCar.heading) * 6 * this.rainIntensity : -2.5;
        const windZ = playerCar ? -Math.cos(playerCar.heading) * 6 * this.rainIntensity : 0;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] += windX * dt;
          arr[i + 1] -= dt * fallSpeed;
          arr[i + 2] += windZ * dt;
          if (arr[i + 1] < 0) {
            arr[i] = (Math.random() - 0.5) * 96;
            arr[i + 1] = 36 + Math.random() * 8;
            arr[i + 2] = (Math.random() - 0.5) * 96;
          }
        }
        posAttr.needsUpdate = true;
        (this.rainPoints.material as THREE.PointsMaterial).opacity = Math.min(0.75, this.rainIntensity * 0.65);
        this.rainPoints.position.set(this.camera.position.x, 0, this.camera.position.z);
      }
    }

    if (
      this.tireSprayPoints &&
      this.sprayVel &&
      this.sprayAge &&
      this.sprayLife &&
      this.gameState === 'playing'
    ) {
      const posAttr = this.tireSprayPoints.geometry.attributes.position as THREE.BufferAttribute;
      const colAttr = this.tireSprayPoints.geometry.attributes.color as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const cols = colAttr.array as Float32Array;
      const vel = this.sprayVel;
      const ages = this.sprayAge;
      const lives = this.sprayLife;
      const count = arr.length / 3;

      const playerCarRef = this.cars.find((c) => c.isPlayer);
      const pxRef = playerCarRef ? playerCarRef.x : 0;
      const pzRef = playerCarRef ? playerCarRef.z : 0;
      let anyActive = false;

      // Advance existing spray plumes (billow upward, widen & linger in wet air)
      for (let i = 0; i < count; i++) {
        if (ages[i] < lives[i]) {
          anyActive = true;
          ages[i] += dt;
          const idx = i * 3;
          arr[idx] += vel[idx] * dt;
          arr[idx + 1] += vel[idx + 1] * dt;
          arr[idx + 2] += vel[idx + 2] * dt;
          vel[idx] *= 1 - dt * 1.8;
          vel[idx + 2] *= 1 - dt * 1.8;
          vel[idx + 1] = Math.max(0.25, vel[idx + 1] - dt * 1.4);
          if (ages[i] >= lives[i] || arr[idx + 1] > 2.6) {
            arr[idx + 1] = -80;
          }
        }
      }

      let emitted = false;
      const emitPuff = (
        px: number,
        py: number,
        pz: number,
        vx: number,
        vy: number,
        vz: number,
        life: number,
        r: number,
        g: number,
        b: number
      ) => {
        emitted = true;
        anyActive = true;
        const i = this.sprayCursor % count;
        const idx = i * 3;
        arr[idx] = px;
        arr[idx + 1] = py;
        arr[idx + 2] = pz;
        vel[idx] = vx;
        vel[idx + 1] = vy;
        vel[idx + 2] = vz;
        ages[i] = 0;
        lives[i] = life;
        cols[idx] = r;
        cols[idx + 1] = g;
        cols[idx + 2] = b;
        this.sprayCursor += 1;
      };

      // Subtle, low-lying rooster-tail mist behind rear wheels & light lockup smoke
      const isWetSpray = this.rainIntensity > 0.04;
      for (const car of this.cars) {
        if (car.speed < 14) continue;
        // Skip distant cars (> 110m from player) so GPU/CPU never waste work on offscreen mist
        if (!car.isPlayer) {
          const dx = car.x - pxRef;
          const dz = car.z - pzRef;
          if (dx * dx + dz * dz > 12100) continue;
        }
        const sinH = Math.sin(car.heading);
        const cosH = Math.cos(car.heading);
        const rightX = -cosH;
        const rightZ = sinH;
        if (isWetSpray && (car.isPlayer || Math.random() < 0.55)) {
          const speedNorm = Math.min(1, car.speed / 85);
          const wheelSide = Math.random() < 0.34 ? (Math.random() - 0.5) * 0.5 : Math.random() < 0.5 ? -0.88 : 0.88;
          const isCenter = Math.abs(wheelSide) < 0.35;
          const backDist = 2.1 + Math.random() * 0.65;
          const px = car.x - sinH * backDist + rightX * wheelSide + (Math.random() - 0.5) * 0.25;
          const py = car.y + (isCenter ? 0.38 : 0.22) + Math.random() * 0.25;
          const pz = car.z - cosH * backDist + rightZ * wheelSide + (Math.random() - 0.5) * 0.25;
          const driftOut = wheelSide * (0.55 + Math.random() * 0.55);
          const vx = rightX * driftOut - sinH * (speedNorm * 2.0) + (Math.random() - 0.5) * 0.4;
          const vy = 0.65 + speedNorm * 0.75 + Math.random() * 0.3;
          const vz = rightZ * driftOut - cosH * (speedNorm * 2.0) + (Math.random() - 0.5) * 0.4;
          const redGlow = isCenter && Math.sin(now * 0.02 + car.trackIdx * 0.7) > 0.1;
          emitPuff(
            px,
            py,
            pz,
            vx,
            vy,
            vz,
            0.28 + speedNorm * 0.36 + Math.random() * 0.12,
            redGlow ? 0.96 : 0.82,
            redGlow ? 0.62 : 0.88,
            redGlow ? 0.6 : 0.96
          );
        }
        // Subtle front-tire smoke puffs during hard lockup
        if (car.isLockingUp && Math.random() < 0.6) {
          const side = Math.random() < 0.5 ? -0.9 : 0.9;
          emitPuff(
            car.x + sinH * 1.25 + rightX * side,
            car.y + 0.18 + Math.random() * 0.15,
            car.z + cosH * 1.25 + rightZ * side,
            rightX * side * 1.1 + (Math.random() - 0.5) * 0.4,
            1.1 + Math.random() * 0.45,
            rightZ * side * 1.1 + (Math.random() - 0.5) * 0.4,
            0.36 + Math.random() * 0.18,
            0.96,
            0.96,
            0.98
          );
        }
      }
      this.tireSprayPoints.visible = anyActive;
      if (anyActive) {
        posAttr.needsUpdate = true;
        if (emitted) colAttr.needsUpdate = true;
        (this.tireSprayPoints.material as THREE.PointsMaterial).opacity =
          0.1 + this.rainIntensity * 0.16;
      }
    }

    if (
      this.sparkMesh &&
      this.sparkPos &&
      this.sparkVel &&
      this.sparkAge &&
      this.sparkLife &&
      this.sparkFloorY
    ) {
      if (this.gameState === 'playing') {
        const count = this.sparkAge.length;
        const drag = Math.max(0, 1 - dt * 1.35);
        let playerGlowTarget = 0;
        for (const car of this.cars) {
          const absSpd = Math.abs(car.speed);

          // High-G front wing floor & splitter titanium cornering sparks
          const cornerEval = computeFrontWingCornerSparks({
            speed: car.speed,
            angularVel: car.angularVel,
            heading: car.heading,
            x: car.x,
            y: car.y,
            z: car.z,
            groundPitch: car.groundPitch,
            groundRoll: car.groundRoll,
            onKerb: car.onKerb,
            frontWing: car.frontWing,
          });
          if (cornerEval.active) {
            const prevAcc = this.cornerSparkAccum.get(car.id) ?? 0;
            const nextAcc = prevAcc + cornerEval.emitRatePerSec * dt;
            const emitCount = Math.min(8, Math.floor(nextAcc));
            this.cornerSparkAccum.set(car.id, nextAcc - emitCount);
            if (emitCount > 0) {
              this.emitSparkBurst(
                cornerEval.wingOrigin.x,
                cornerEval.wingOrigin.y,
                cornerEval.wingOrigin.z,
                car.heading,
                absSpd,
                emitCount,
                cornerEval.spread,
                cornerEval.upBoost,
                cornerEval.outwardBias,
                cornerEval.wingOrigin.floorY
              );
              if (cornerEval.emitSplitter) {
                this.emitSparkBurst(
                  cornerEval.splitterOrigin.x,
                  cornerEval.splitterOrigin.y,
                  cornerEval.splitterOrigin.z,
                  car.heading,
                  absSpd,
                  Math.max(1, Math.floor(emitCount * 0.5)),
                  cornerEval.spread * 0.72,
                  cornerEval.upBoost * 0.85,
                  cornerEval.outwardBias * 0.6,
                  cornerEval.splitterOrigin.floorY
                );
              }
            }
            if (car.isPlayer && this.cornerSparkGlowMesh) {
              playerGlowTarget = 0.24 + cornerEval.intensity * 0.54;
              const sinH = Math.sin(car.heading);
              const cosH = Math.cos(car.heading);
              this.cornerSparkGlowMesh.position.set(
                cornerEval.wingOrigin.x - sinH * 0.55,
                cornerEval.wingOrigin.floorY + 0.035,
                cornerEval.wingOrigin.z - cosH * 0.55
              );
              this.cornerSparkGlowMesh.rotation.order = 'YXZ';
              this.cornerSparkGlowMesh.rotation.set(car.groundPitch, car.heading, car.groundRoll);
              const s = 0.82 + cornerEval.intensity * 0.62;
              this.cornerSparkGlowMesh.scale.set(s, 1, s * (0.95 + cornerEval.intensity * 0.35));
            }
          } else {
            this.cornerSparkAccum.set(car.id, 0);
          }

          if (car.onKerb && absSpd > 30 && Math.random() < dt * 26) {
            const sinH = Math.sin(car.heading);
            const cosH = Math.cos(car.heading);
            this.emitSparkBurst(
              car.x - sinH * 0.95,
              car.y + 0.04,
              car.z - cosH * 0.95,
              car.heading,
              absSpd,
              2,
              2.6,
              1.4
            );
          } else if (absSpd > 68 && Math.random() < dt * 16) {
            const sinH = Math.sin(car.heading);
            const cosH = Math.cos(car.heading);
            this.emitSparkBurst(
              car.x - sinH * 1.15,
              car.y + 0.03,
              car.z - cosH * 1.15,
              car.heading,
              absSpd,
              1,
              1.8,
              1.1
            );
          }
        }

        if (this.cornerSparkGlowMesh) {
          this.cornerSparkGlowAlpha += (playerGlowTarget - this.cornerSparkGlowAlpha) * Math.min(1, dt * 16);
          const showGlow = this.cornerSparkGlowAlpha > 0.02;
          this.cornerSparkGlowMesh.visible = showGlow;
          if (showGlow) {
            const mat = this.cornerSparkGlowMesh.material as THREE.MeshBasicMaterial;
            mat.opacity = this.cornerSparkGlowAlpha * (0.85 + Math.random() * 0.3);
          }
        }

        let dirty = false;
        for (let i = 0; i < count; i++) {
          if (this.sparkAge[i] < this.sparkLife[i]) {
            dirty = true;
            this.sparkAge[i] += dt;
            const idx = i * 3;
            if (this.sparkAge[i] >= this.sparkLife[i]) {
              this.sparkDummy.position.set(0, -100, 0);
              this.sparkDummy.scale.set(0, 0, 0);
              this.sparkDummy.updateMatrix();
              this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix);
              continue;
            }
            this.sparkVel[idx] *= drag;
            this.sparkVel[idx + 2] *= drag;
            this.sparkVel[idx + 1] -= 18.5 * dt;
            this.sparkPos[idx] += this.sparkVel[idx] * dt;
            this.sparkPos[idx + 1] += this.sparkVel[idx + 1] * dt;
            this.sparkPos[idx + 2] += this.sparkVel[idx + 2] * dt;
            const fy = this.sparkFloorY[i] + 0.02;
            if (this.sparkPos[idx + 1] < fy) {
              this.sparkPos[idx + 1] = fy;
              this.sparkVel[idx + 1] = Math.abs(this.sparkVel[idx + 1]) * 0.44;
            }
            const tRem = Math.max(0.01, 1 - this.sparkAge[i] / this.sparkLife[i]);
            const vx = this.sparkVel[idx];
            const vy = this.sparkVel[idx + 1];
            const vz = this.sparkVel[idx + 2];
            const vLen = Math.hypot(vx, vy, vz);
            this.sparkDummy.position.set(this.sparkPos[idx], this.sparkPos[idx + 1], this.sparkPos[idx + 2]);
            if (vLen > 0.05) {
              this.sparkDummy.lookAt(
                this.sparkPos[idx] + vx,
                this.sparkPos[idx + 1] + vy,
                this.sparkPos[idx + 2] + vz
              );
            }
            this.sparkDummy.scale.set(0.92 * tRem, 0.92 * tRem, Math.min(2.9, 0.72 + vLen * 0.068) * tRem);
            this.sparkDummy.updateMatrix();
            this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix);
          }
        }
        if (dirty) this.sparkMesh.instanceMatrix.needsUpdate = true;
        this.sparkMesh.visible = true;
      } else {
        this.sparkMesh.visible = false;
        if (this.cornerSparkGlowMesh) this.cornerSparkGlowMesh.visible = false;
      }
    }

    // Swirling trackside autumn & forest leaves kicked up in the player's slipstream wake
    if (this.leafMesh && this.leafPos && this.leafVel && this.leafRot && this.gameState !== 'title') {
      const playerRef = this.cars.find((c) => c.isPlayer);
      const px = playerRef ? playerRef.x : 0;
      const py = playerRef ? playerRef.y : 0;
      const pz = playerRef ? playerRef.z : 0;
      const pSpd = playerRef ? Math.abs(playerRef.speed) : 0;
      const pSin = playerRef ? Math.sin(playerRef.heading) : 0;
      const pCos = playerRef ? Math.cos(playerRef.heading) : 1;
      const count = this.leafMesh.count;
      const pos = this.leafPos;
      const vel = this.leafVel;
      const rot = this.leafRot;
      const timeSec = now * 0.001;
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const dx = pos[idx] - px;
        const dz = pos[idx + 2] - pz;
        const distSq = dx * dx + dz * dz;
        if (pSpd > 14 && distSq < 68) {
          const kick = (1 - distSq / 68) * Math.min(1.6, pSpd / 45) * dt;
          vel[idx] += (dx * 1.4 - pSin * 4.5) * kick * 3.8;
          vel[idx + 1] += (3.8 + Math.random() * 2.4) * kick * 3.0;
          vel[idx + 2] += (dz * 1.4 - pCos * 4.5) * kick * 3.8;
        }
        pos[idx] += (vel[idx] + Math.sin(timeSec * 1.4 + i) * 0.85) * dt;
        pos[idx + 1] += vel[idx + 1] * dt;
        pos[idx + 2] += (vel[idx + 2] + Math.cos(timeSec * 1.1 + i * 0.7) * 0.85) * dt;
        vel[idx] *= 1 - dt * 0.9;
        vel[idx + 2] *= 1 - dt * 0.9;
        vel[idx + 1] += (-0.52 - vel[idx + 1]) * dt * 1.3;
        rot[idx] += (1.2 + (i % 5) * 0.25) * dt;
        rot[idx + 1] += (1.6 + (i % 3) * 0.3) * dt;
        rot[idx + 2] += (0.85 + (i % 4) * 0.2) * dt;

        if (
          Math.abs(pos[idx] - px) > 48 ||
          Math.abs(pos[idx + 2] - pz) > 48 ||
          pos[idx + 1] < py + 0.08
        ) {
          pos[idx] = px + (Math.random() - 0.5) * 86;
          pos[idx + 1] = py + 2.8 + Math.random() * 6.2;
          pos[idx + 2] = pz + (Math.random() - 0.5) * 86;
          vel[idx] = (Math.random() - 0.5) * 1.4;
          vel[idx + 1] = -0.35 - Math.random() * 0.65;
          vel[idx + 2] = (Math.random() - 0.5) * 1.4;
        }
        this.leafDummy.position.set(pos[idx], pos[idx + 1], pos[idx + 2]);
        this.leafDummy.rotation.set(rot[idx], rot[idx + 1], rot[idx + 2]);
        const sc = 0.78 + (i % 5) * 0.14;
        this.leafDummy.scale.set(sc, sc, sc);
        this.leafDummy.updateMatrix();
        this.leafMesh.setMatrixAt(i, this.leafDummy.matrix);
      }
      this.leafMesh.instanceMatrix.needsUpdate = true;
      this.leafMesh.visible = true;
    } else if (this.leafMesh) {
      this.leafMesh.visible = false;
    }

    if (this.gameState === 'photo') {
      this.stepPhotoCameraInput(dt);
      this.renderPhotoFrame();
    } else if (this.gameState === 'title' && this.titleView === 'garage' && this.garageShowroom) {
      const inTimedTransition =
        this.titleCamTransition?.kind === 'garage-enter' ||
        this.titleCamTransition?.kind === 'garage-preset' ||
        this.titleCamTransition?.kind === 'garage-race-exit';
      if (!inTimedTransition) {
        if (!this.garageDragging) {
          // Smooth inertia coasting after releasing a drag
          if (Math.abs(this.garageVelYaw) > 0.0002 || Math.abs(this.garageVelPitch) > 0.0002) {
            this.garageTargetYaw += this.garageVelYaw;
            this.garageTargetPitch = Math.max(0.06, Math.min(1.46, this.garageTargetPitch + this.garageVelPitch));
            const decay = Math.pow(0.04, dt);
            this.garageVelYaw *= decay;
            this.garageVelPitch *= decay;
          } else if (this.garageAutoSpin) {
            this.garageIdleTimer += dt;
            if (this.garageIdleTimer > 1.2) {
              this.garageTargetYaw += dt * 0.22;
            }
          }
        }
        const damp = 1 - Math.exp(-11 * Math.min(dt, 0.05));
        this.garageYaw += (this.garageTargetYaw - this.garageYaw) * damp;
        this.garagePitch += (this.garageTargetPitch - this.garagePitch) * damp;
        this.garageZoom += (this.garageTargetZoom - this.garageZoom) * damp;
      }
      this.renderGarageFrame();
    } else if (this.replayActive) {
      // Replay panel drives camera & car transforms directly
    } else {
      this.updateCamera(dt, false);
      this.camTrauma = Math.max(0, this.camTrauma - dt * 1.9);
      if (!this.isSoftwareGl) {
        const giFrame = getGraphicIntensityProfile(this.graphicIntensity);
        if (this.shadowFrameCounter++ % giFrame.shadowUpdateEveryNFrames === 0) {
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
      this.renderer.render(this.scene, this.camera);
    }
    if (!this.firstFrameReported) {
      this.firstFrameReported = true;
      this.callbacks.onLoadProgress?.(100, 'Ready on the grid');
    }

    if (now - this.lastHudPush > 66) {
      this.pushHud(false);
    }

    this.scheduleNextFrame();
  }

  private updateSimulation(dt: number, now: number): void {
    // Cinematic pre-race grid showcase + 3-2-1 orbiting countdown (tracks real pacing across all devices)
    let racing = true;
    if (this.preRaceActive) {
      this.preRaceElapsed += dt;
      const pr = getPreRaceState(this.preRaceElapsed, true);
      const phaseChanged = pr.phase !== this.preRacePhase;
      this.preRacePhase = pr.phase;
      this.countdownNumber = pr.countdownNumber;
      racing = pr.racing;

      if (pr.phase === 'count3' || pr.phase === 'count2' || pr.phase === 'count1') {
        this.countdownStage = pr.lightsCount;
        this.setStartLights(pr.lightsCount);
        if (pr.phase !== this.lastPreRaceBeepPhase) {
          this.lastPreRaceBeepPhase = pr.phase;
          this.audio.playCountdownBeep(false);
        }
      } else if (pr.phase === 'go') {
        this.countdownStage = -1;
        this.setStartLights(0);
        if (pr.phase !== this.lastPreRaceBeepPhase) {
          this.lastPreRaceBeepPhase = pr.phase;
          this.audio.playCountdownBeep(true);
        }
      } else if (pr.phase === 'none') {
        this.preRaceActive = false;
        this.countdownStage = -2;
        this.setStartLights(0);
      } else {
        this.countdownStage = 0;
      }

      if (phaseChanged) {
        this.pushHud(true);
      }
    }

    if (racing) {
      this.raceElapsedMs += dt * 1000;
    }

    const subSteps = 2;
    const subDt = dt / subSteps;
    const playerInput = this.readPlayerInput();
    const totalLaps = this.isQualifying ? 1 : this.config.mode === 'timetrial' ? 0 : this.config.laps;

    // Handle active pit stop service timer and release
    const playerRef = this.cars.find((c) => c.isPlayer);
    if (this.pitPhase === 'released') {
      this.pitReleasedTimer -= dt;
      if (this.pitReleasedTimer <= 0) {
        this.pitPhase = 'none';
        this.pitReleasedTimer = 0;
        this.pushHud(true);
      }
    }

    if (this.pitPhase === 'servicing' && playerRef) {
      this.pitElapsedSec += dt;
      playerRef.vx = 0;
      playerRef.vz = 0;
      playerRef.speed = 0;
      playerRef.lateralSpeed = 0;
      playerRef.angularVel = 0;
      playerRef.steerAngle = 0;
      playerRef.rpm = 0.28 + Math.abs(Math.sin(this.pitElapsedSec * 9.5)) * 0.14;

      if (this.pitElapsedSec >= this.pitDurationSec) {
        playerRef.compound = this.pitSelectedCompound;
        playerRef.tireWear = [100, 100, 100, 100];
        playerRef.tireTemp = [78, 78, 80, 80];
        playerRef.frontWing = this.pitQueuedFrontWing;
        playerRef.rearWing = this.pitQueuedRearWing;
        const rig = this.carRigs.get(playerRef.id);
        if (rig) {
          rig.compoundMat.color.set(COMPOUND_META[playerRef.compound].color);
        }
        this.pitStops += 1;
        this.lastPitStopSec = this.pitDurationSec;
        this.lastPitCompound = playerRef.compound;
        this.pitPhase = 'released';
        this.pitReleasedTimer = 2.8;
        this.pitOpen = false;
        this.boxQueued = false;
        this.audio.playShiftPop();
        this.pushHud(true);
      }
    } else if (
      racing &&
      playerRef &&
      this.boxQueued &&
      this.pitPhase === 'none' &&
      isTrackInPitBoxTrigger(playerRef.trackT)
    ) {
      this.beginPitStop();
    }

    for (let step = 0; step < subSteps; step++) {
      for (const car of this.cars) {
        if (car.isPlayer && this.pitPhase === 'servicing') {
          continue;
        }
        const effTod = resolveEffectiveTimeOfDay(
          this.config.timeOfDay,
          this.trackData.circuit.biome.isNight,
          this.config.story?.atmosphere
        );
        const effWeather =
          this.currentWetness >= 0.42 ? 'wet' : this.currentCloudCover >= 0.48 ? 'overcast' : this.config.weather;
        const input = car.isPlayer
          ? playerInput
          : computeAiInput(car, this.trackData, this.cars, effWeather, effTod);
        let exState = this.exhaustState.get(car.id);
        if (!exState) {
          exState = { prevGear: car.gear, prevThrottle: input.throttle, throttle: input.throttle, popTimer: 0, popIntensity: 0, heat: 0 };
          this.exhaustState.set(car.id, exState);
        } else {
          exState.throttle = input.throttle;
        }
        const slipstream = racing ? this.computeSlipstream(car) : 0;
        const events = stepCarPhysics(car, input, this.trackData, subDt, {
          weather: effWeather,
          assists: this.config.assists,
          totalLaps,
          racing,
          slipstreamFactor: slipstream,
          wetness: this.config.dynamicWeather && this.config.mode !== 'timetrial' ? this.currentWetness : undefined,
          cloudCover: this.config.dynamicWeather && this.config.mode !== 'timetrial' ? this.currentCloudCover : undefined,
          timeOfDay: effTod,
        });

        if (car.isPlayer) {
          for (const ev of events) {
            if (ev.type === 'shift') {
              const newGear = ev.gear ?? car.gear;
              if (newGear < this.lastPlayerGear) {
                this.audio.playDownshift(newGear);
              } else {
                this.audio.playUpshift(newGear);
              }
              this.lastPlayerGear = newGear;
            } else if (ev.type === 'barrier' && (ev.impact ?? 0) > 0.08) {
              const imp = ev.impact ?? 0.3;
              this.emitSparkBurst(
                car.x,
                car.y + 0.35,
                car.z,
                car.heading,
                Math.abs(car.speed),
                Math.min(18, Math.round(6 + imp * 16)),
                6.5,
                3.2
              );
              if (imp > 0.12) {
                this.camTrauma = Math.min(1, this.camTrauma + imp * 0.7);
                this.audio.playImpact(imp);
              }
            } else if (ev.type === 'sector' && ev.sector && ev.timeMs !== undefined) {
              const prevBest = car.bestSectorTimes[ev.sector - 1];
              const delta = prevBest !== null && prevBest !== ev.timeMs ? ev.timeMs - prevBest : null;
              const status: SectorFlash['status'] =
                prevBest === null || ev.timeMs <= prevBest ? 'purple' : delta !== null && delta < 400 ? 'green' : 'yellow';
              this.sectorFlash = {
                sector: ev.sector,
                timeMs: ev.timeMs,
                deltaMs: delta,
                status,
                expiresAt: now + 2600,
              };
            } else if (ev.type === 'lap' && ev.timeMs !== undefined) {
              const effWeather = this.currentWetness >= 0.42 ? 'wet' : this.currentCloudCover >= 0.48 ? 'overcast' : this.config.weather;
              const finalizedGhost = this.ghostRecorder.finalize(this.config.circuitId, ev.timeMs, this.config.teamId);
              if (finalizedGhost && saveGhostIfFaster(finalizedGhost)) {
                this.activeGhostLap = finalizedGhost;
                this.rebuildGhostRig();
              }
              this.ghostRecorder.reset();
              const saved = saveBestLap(this.config.circuitId, ev.timeMs, this.config.teamId, effWeather);
              this.records = saved.records;
              if (saved.isNewRecord) {
                this.isNewRecord = true;
                this.callbacks.onRecordsChange(this.records);
              }
              if (this.isQualifying) {
                const playerTeam = this.getResolvedPlayerTeam();
                const ranked = rankQualifyingGrid(
                  {
                    id: 'player',
                    name: `${playerTeam.driverName} (You)`,
                    surname: playerTeam.driverName.split(' ').slice(-1)[0] ?? 'You',
                    code: playerTeam.driverCode,
                    teamCode: playerTeam.code,
                    color: playerTeam.primary,
                    compound: car.compound,
                    isPlayer: true,
                    lapTimeMs: Math.round(ev.timeMs),
                  },
                  this.qualifyingAiEntries
                );
                this.qualifyingStandings = ranked.standings;
                this.qualifyingPlayerPosition = ranked.playerPosition;
                this.qualifyingGridSlot = ranked.playerGridSlot;
                this.finishRace();
              } else if (car.finished) {
                this.finishRace();
              }
            }
          }
        }
      }

      if (racing) {
        const collisionImpact = resolveCarCollisions(this.cars);
        if (collisionImpact > 0.08) {
          this.camTrauma = Math.min(1, this.camTrauma + collisionImpact * 0.6);
          this.audio.playImpact(collisionImpact);
        }
      }
    }

    // Sync car 3D meshes & live Ghost Car hologram
    const player = this.cars.find((c) => c.isPlayer);
    for (const car of this.cars) {
      const rig = this.carRigs.get(car.id);
      if (rig) this.syncCarRig(car, rig, dt);
    }

    if (player && this.gameState === 'playing' && this.countdownStage === -2) {
      this.ghostRecorder.record({
        tMs: player.currentLapMs,
        x: player.x,
        y: player.y,
        z: player.z,
        h: player.heading,
        p: player.groundPitch + player.bodyPitch,
        r: player.groundRoll + player.bodyRoll,
        s: player.steerAngle,
        u: player.trackT,
      });
      if (this.ghostRig && this.activeGhostLap && this.ghostEnabled) {
        const gs = sampleGhostAtTime(this.activeGhostLap.samples, player.currentLapMs);
        if (gs) {
          this.ghostRig.root.visible = true;
          this.ghostRig.root.position.set(gs.x, gs.y, gs.z);
          this.ghostRig.root.rotation.order = 'YXZ';
          this.ghostRig.root.rotation.set(gs.p, gs.h, gs.r);
          this.ghostDeltaMs = computeGhostDeltaMs(
            player.currentLapMs,
            player.trackT,
            this.activeGhostLap.samples
          );
        }
      } else if (this.ghostRig) {
        this.ghostRig.root.visible = false;
        this.ghostDeltaMs = null;
      }
    } else if (this.ghostRig) {
      this.ghostRig.root.visible = false;
    }

    if (player && this.gameState === 'playing') {
      const speedRatio = Math.min(1.1, Math.abs(player.speed) / 96);
      // Compute how deeply player sits inside a rival car's dense spray wake (clears when stepping sideways!)
      let targetInSpray = 0;
      if ((this.config.weather === 'wet' || this.currentWetness >= 0.32) && player.speed > 12) {
        const sinP = Math.sin(player.heading);
        const cosP = Math.cos(player.heading);
        for (const other of this.cars) {
          if (other.id === player.id || other.speed < 12) continue;
          if (Math.abs(other.y - player.y) > 3.0) continue;
          const dx = other.x - player.x;
          const dz = other.z - player.z;
          const ahead = dx * sinP + dz * cosP;
          if (ahead > 2.5 && ahead < 38) {
            const lat = Math.abs(-dx * cosP + dz * sinP);
            if (lat < 4.2) {
              const distFactor = 1 - (ahead - 2.5) / 35.5;
              const latFactor = 1 - lat / 4.2;
              targetInSpray = Math.max(targetInSpray, distFactor * latFactor * Math.min(1, other.speed / 55));
            }
          }
        }
      }
      this.playerInSpray += (targetInSpray - this.playerInSpray) * Math.min(1, dt * 6.5);

      const wetIntensity = this.config.weather === 'wet' || this.currentWetness >= 0.15 ? Math.max(this.rainIntensity, this.currentWetness * 0.6) : 0;
      this.audio.updateTelemetry(
        player.rpm,
        playerInput.throttle,
        player.slipAmount,
        player.onKerb,
        true,
        playerInput.brake,
        speedRatio,
        Boolean(playerInput.ers && player.ers > 0.05),
        wetIntensity,
        this.playerInSpray
      );
      // Keep directional shadow frustum tightly centered and texel-snapped to active Time-of-Day sun
      if (!this.isSoftwareGl) {
        const giShadow = getGraphicIntensityProfile(this.graphicIntensity);
        const sunOff = this.currentActiveSunPos;
        this.shadowSunDir.set(sunOff[0] * 0.45, Math.max(24, sunOff[1]) * 0.65, sunOff[2] * 0.45);
        snapShadowLightTarget(
          player,
          this.shadowSunDir,
          giShadow.shadowFrustumHalf,
          giShadow.shadowMapSize,
          this.shadowTargetOut,
          this.shadowLightOut,
          115
        );
        this.sunLight.target.position.copy(this.shadowTargetOut);
        this.sunLight.position.copy(this.shadowLightOut);
        this.sunLight.target.updateMatrixWorld();
      }
      // Step Safety Car / Virtual Safety Car race control system (balanced arcade-sim)
      if (racing && this.config.mode === 'race' && !this.isQualifying && this.config.safetyCarEnabled !== false) {
        const leader = this.cars.reduce((best, c) => (c.totalProgress > best.totalProgress ? c : best), player);
        const totalLapsSafe = Math.max(1, this.config.laps);
        const raceProgress = Math.min(1, leader.totalProgress / totalLapsSafe);
        const severeIncident = player.offTrack && Math.abs(player.speed) < 12 && this.raceElapsedMs > 18000;
        const rcRes = stepRaceControl(this.raceControl, dt, {
          enabled: true,
          raceProgress,
          totalLaps: this.config.laps,
          playerSpeedKmh: Math.round(Math.abs(player.speed) * 3.6),
          leaderProgress: leader.trackT,
          severePlayerIncident: severeIncident,
        });
        this.raceControl = rcRes.next;
        if (rcRes.justDeployed) {
          this.audio.playCountdownBeep(false);
        } else if (rcRes.justWentGreen) {
          this.audio.playCountdownBeep(true);
        }

        // Gentle arcade-sim speed capping during SC/VSC so pack bunches cleanly without frustrating players
        if (this.raceControl.flag === 'sc' || this.raceControl.flag === 'vsc') {
          const capMs = this.raceControl.targetSpeedKmh / 3.6;
          for (const c of this.cars) {
            if (!c.isPlayer && c.speed > capMs) {
              c.speed += (capMs - c.speed) * Math.min(1, dt * 2.5);
            }
          }
        }
        // Position animated GT Safety Car ahead of the leader during full SC period
        if (this.safetyCarRig) {
          const showSc = this.raceControl.flag === 'sc' || (this.raceControl.flag === 'ending' && this.raceControl.targetSpeedKmh <= 165);
          this.safetyCarRig.root.visible = showSc;
          if (showSc) {
            const samples = this.trackData.samples;
            const sIdx = Math.floor(this.raceControl.scProgress * samples.length) % samples.length;
            const sp = samples[sIdx];
            if (sp) {
              this.safetyCarRig.root.position.set(sp.x, sp.y, sp.z);
              this.safetyCarRig.root.rotation.set(0, sp.heading, 0);
              this.safetyCarRig.updateStrobe(now * 0.001);
            }
          }
        }
      } else if (this.safetyCarRig) {
        this.safetyCarRig.root.visible = false;
      }

      // Dynamic speed-reactive racing line color updates (~10 Hz for smooth zero-lag cues)
      if (this.racingLineMesh && this.racingLineMesh.visible && this.racingLineProfile.length > 0) {
        this.racingLineColorTick += dt;
        if (this.racingLineColorTick >= 0.1) {
          this.racingLineColorTick = 0;
          const colorAttr = this.racingLineMesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
          if (colorAttr) {
            const arr = colorAttr.array as Float32Array;
            const pSpeed = Math.abs(player.speed);
            const profLen = this.racingLineProfile.length;
            const maxVerts = Math.floor(arr.length / 6);
            for (let i = 0; i < maxVerts; i++) {
              const p = this.racingLineProfile[i % profLen];
              const [r, g, b] = getRacingLineColor(pSpeed, p.targetSpeedMs);
              const idx = i * 6;
              arr[idx] = r;
              arr[idx + 1] = g;
              arr[idx + 2] = b;
              arr[idx + 3] = r;
              arr[idx + 4] = g;
              arr[idx + 5] = b;
            }
            colorAttr.needsUpdate = true;
          }
        }
      }

      // Record lightweight Telemetry & Replay frame (~15 Hz ring buffer)
      if (racing && this.countdownStage === -2) {
        this.replayRecorder.record({
          tMs: this.raceElapsedMs,
          lap: player.lap,
          speedKmh: Math.round(Math.abs(player.speed) * 3.6),
          gear: player.gear,
          rpm: player.rpm,
          throttle: playerInput.throttle,
          brake: playerInput.brake,
          drs: player.drsActive,
          ers: player.ersActive,
          steer: player.steerAngle,
          player: { id: 'player', x: player.x, y: player.y, z: player.z, heading: player.heading },
          cars: this.cars
            .filter((c) => !c.isPlayer)
            .map((c) => ({ id: c.id, x: c.x, y: c.y, z: c.z, heading: c.heading })),
        });
      }
    }

    if (this.sectorFlash && now > this.sectorFlash.expiresAt) {
      this.sectorFlash = null;
    }
  }

  private finishRace(): void {
    if (this.gameState === 'gameover') return;
    this.gameState = 'gameover';
    this.finishReason = 'finished';
    this.keys.clear();
    document.body.dataset.state = 'gameover';
    this.audio.setMusicMode('gameover');
    this.audio.stopEngineAudio(true);
    this.audio.playFanfare();
    this.callbacks.onRaceFinished?.(this.buildStandings());
    this.callbacks.onStateChange('gameover');
    this.pushHud(true);
  }

  private updateCamera(dt: number, snap: boolean): void {
    const player = this.cars.find((c) => c.isPlayer) ?? this.cars[0];
    if (!player) return;

    if (this.gameState === 'title') {
      // Dramatic low-angle cinematic close-up rear shot of the hero F1 car silhouetted against sunset
      const isPortrait = this.camera.aspect < 0.9;
      const sinH = Math.sin(player.heading);
      const cosH = Math.cos(player.heading);
      // Forward (+sinH, +cosH), Left (+cosH, -sinH)
      const fwdX = sinH;
      const fwdZ = cosH;
      const leftX = cosH;
      const leftZ = -sinH;
      const breathe = Math.sin(this.showcaseAngle * 0.55) * 0.22;

      if (isPortrait) {
        // Frame entire rear silhouette cleanly in lower half, leaving clear upper sky zone for APEX CORSA mark
        _camDesired.set(
          player.x - fwdX * 7.2 + leftX * (0.18 + breathe * 0.35),
          player.y + 1.56,
          player.z - fwdZ * 7.2 + leftZ * (0.18 + breathe * 0.35)
        );
        _camLookDesired.set(player.x + fwdX * 1.8, player.y + 1.48, player.z + fwdZ * 1.8);
      } else {
        // Dramatic low-angle close-up framing BOTH wide rear slicks, wing & glowing taillight on the right
        const distBack = 5.45;
        const sideOffset = 0.25 + breathe * 0.3;
        _camDesired.set(
          player.x - fwdX * distBack + leftX * sideOffset,
          player.y + 1.02 + Math.sin(this.showcaseAngle * 0.4) * 0.06,
          player.z - fwdZ * distBack + leftZ * sideOffset
        );
        _camLookDesired.set(
          player.x + fwdX * 2.1 + leftX * 1.38,
          player.y + 0.94,
          player.z + fwdZ * 2.1 + leftZ * 1.38
        );
      }

      const tr = this.titleCamTransition;
      let nextFov = isPortrait ? 54 : 50;
      let pushDist = 0;
      let dropY = 0;
      if (tr && (tr.kind === 'menu-exit' || tr.kind === 'menu-enter')) {
        const raw = Math.min(1, Math.max(0, (performance.now() - tr.startMs) / tr.durationMs));
        if (tr.kind === 'menu-exit') {
          const ease = raw * raw * raw;
          pushDist = 1.65 * ease;
          dropY = -0.22 * ease;
          nextFov -= 10 * ease;
        } else {
          const ease = 1 - Math.pow(1 - raw, 3);
          pushDist = 1.2 * (1 - ease);
          dropY = -0.14 * (1 - ease);
          nextFov -= 6 * (1 - ease);
          if (raw >= 1) this.titleCamTransition = null;
        }
      }

      if (pushDist !== 0 || dropY !== 0) {
        _camDesired.x += fwdX * pushDist;
        _camDesired.z += fwdZ * pushDist;
        _camDesired.y += dropY;
      }

      if (!this.camInitialized || snap) {
        this.currentCamPos.copy(_camDesired);
        this.currentLookAt.copy(_camLookDesired);
        this.camInitialized = true;
      } else {
        const k = tr ? 1 - Math.exp(-14 * dt) : 1 - Math.exp(-4 * dt);
        this.currentCamPos.lerp(_camDesired, k);
        this.currentLookAt.lerp(_camLookDesired, k);
      }
      if (Math.abs(this.camera.fov - nextFov) > 0.05) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    const sinH = Math.sin(player.heading);
    const cosH = Math.cos(player.heading);
    // Right vector perpendicular to forward (sinH, 0, cosH)
    const rightX = -cosH;
    const rightZ = sinH;

    // Align camera look/height subtly with road incline so hills frame naturally without clipping asphalt
    const slopeUp = Math.sin(-player.groundPitch);
    const cosSlope = Math.cos(player.groundPitch);

    // Normal gameplay camera target (used directly AND as final landing point for countdown "1")
    const normalPos = _normalPos;
    const normalLook = _normalLook;
    if (this.cameraMode === 'chase') {
      normalPos.set(player.x - sinH * 8.2 * cosSlope, player.y + 3.15 - slopeUp * 2.2, player.z - cosH * 8.2 * cosSlope);
      normalLook.set(player.x + sinH * 8.5, player.y + 1.05 + slopeUp * 6.8, player.z + cosH * 8.5);
    } else if (this.cameraMode === 'far') {
      normalPos.set(player.x - sinH * 12.2 * cosSlope, player.y + 4.8 - slopeUp * 3.0, player.z - cosH * 12.2 * cosSlope);
      normalLook.set(player.x + sinH * 9.5, player.y + 1.1 + slopeUp * 7.5, player.z + cosH * 9.5);
    } else if (this.cameraMode === 'tcam') {
      const mountY = 1.38 * cosSlope;
      const mountFwd = -0.28 - slopeUp * 1.38;
      normalPos.set(player.x + sinH * mountFwd, player.y + mountY, player.z + cosH * mountFwd);
      normalLook.set(player.x + sinH * 18.0, player.y + 0.72 + slopeUp * 15.0, player.z + cosH * 18.0);
    } else {
      const mountY = 0.84 * cosSlope;
      const mountFwd = 0.08 - slopeUp * 0.84;
      normalPos.set(player.x + sinH * mountFwd, player.y + mountY, player.z + cosH * mountFwd);
      normalLook.set(player.x + sinH * 18.0, player.y + 0.78 + slopeUp * 15.0, player.z + cosH * 18.0);
    }
    const baseFov = this.cameraMode === 'cockpit' ? 70 : this.cameraMode === 'tcam' ? 66 : 60;

    // Dramatic low front-3/4 pit-box camera while pit crew changes tires & wings
    if (this.gameState === 'playing' && this.pitPhase === 'servicing') {
      const isPortrait = this.camera.aspect < 0.9;
      const sweep = Math.sin(this.pitElapsedSec * 1.1) * 0.35;
      const fwdDist = isPortrait ? 6.8 : 5.8;
      const sideDist = isPortrait ? 5.9 : 5.4;
      const camY = isPortrait ? 2.65 : 2.15;
      _camDesired.set(
        player.x + sinH * (fwdDist - sweep * 0.4) + rightX * (sideDist + sweep),
        player.y + camY,
        player.z + cosH * (fwdDist - sweep * 0.4) + rightZ * (sideDist + sweep)
      );
      _camLookDesired.set(player.x - sinH * 0.35, player.y + (isPortrait ? 0.35 : 0.62), player.z - cosH * 0.35);
      const pitAlpha = snap ? 1 : Math.min(1, dt * 6.5);
      this.currentCamPos.lerp(_camDesired, pitAlpha);
      this.currentLookAt.lerp(_camLookDesired, pitAlpha);
      this.camera.fov += ((isPortrait ? 58 : 52) - this.camera.fov) * pitAlpha;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    // Cinematic Pre-Race Showcase & Multi-Angle 3-2-1 Orbit Camera
    if (this.gameState === 'playing' && this.preRaceActive) {
      const pr = getPreRaceState(this.preRaceElapsed, true);
      if (pr.cameraActive) {
        const isPortrait = this.camera.aspect < 0.9;
        const p = pr.phaseProgress;
        let introFov = 58;

        if (pr.phase === 'map') {
          // 5-second high aerial sweep showcasing the ENTIRE circuit layout, corners & grandstands
          const samples = this.trackData.samples;
          let minX = Infinity;
          let maxX = -Infinity;
          let minZ = Infinity;
          let maxZ = -Infinity;
          for (let i = 0; i < samples.length; i += 4) {
            const s = samples[i];
            if (s.x < minX) minX = s.x;
            if (s.x > maxX) maxX = s.x;
            if (s.z < minZ) minZ = s.z;
            if (s.z > maxZ) maxZ = s.z;
          }
          const cx = (minX + maxX) * 0.5;
          const cz = (minZ + maxZ) * 0.5;
          const span = Math.max(maxX - minX, maxZ - minZ, 180);
          const e = easeInOutCubic(p);
          const orbitYaw = -0.8 + e * 1.95; // wide graceful pan across the full track
          const radius = span * (isPortrait ? 0.78 : 0.62) * (1.06 - e * 0.14);
          const altRatio = this.config.circuitId === 'singapore'
            ? (isPortrait ? 0.56 : 0.42)
            : (isPortrait ? 0.48 : 0.31);
          const alt = span * altRatio * (1.05 - e * 0.18);

          _camDesired.set(
            cx + Math.sin(orbitYaw) * radius,
            alt,
            cz + Math.cos(orbitYaw) * radius
          );
          _camLookDesired.set(
            cx + (player.x - cx) * e * 0.22,
            0,
            cz + (player.z - cz) * e * 0.22
          );
          introFov = isPortrait ? 58 : 50;
        } else if (pr.phase === 'grid') {
          // 2-second multi-angle starting grid overview (2 snappy broadcast cuts!)
          const sf = this.trackData.samples[0];
          const sfSin = Math.sin(sf.heading);
          const sfCos = Math.cos(sf.heading);
          const sfRx = -sfCos;
          const sfRz = sfSin;

          if (p < 0.5) {
            // Angle A (0..1s): High front-left establishing shot framing the packed grid head-on under the gantry
            const k = easeInOutCubic(p / 0.5);
            const distAhead = 12 - k * 5;
            const side = (isPortrait ? -11 : -14) + k * 4;
            _camDesired.set(
              sf.x + sfSin * distAhead + sfRx * side,
              sf.y + (isPortrait ? 8.2 : 6.6) - k * 1.1,
              sf.z + sfCos * distAhead + sfRz * side
            );
            _camLookDesired.set(
              sf.x - sfSin * 16,
              sf.y + 1.0,
              sf.z - sfCos * 16
            );
            introFov = isPortrait ? 60 : 54;
          } else {
            // Angle B (1..2s): Low fast right-side tracking shot gliding past the starting pack, locked onto the cars
            const k = easeOutCubic((p - 0.5) / 0.5);
            const along = -6 - k * 20;
            const side = isPortrait ? 10.5 : 11.2;
            _camDesired.set(
              sf.x + sfSin * along + sfRx * side,
              sf.y + 2.9 - k * 0.4,
              sf.z + sfCos * along + sfRz * side
            );
            _camLookDesired.set(
              sf.x - sfSin * 15,
              sf.y + 0.9,
              sf.z - sfCos * 15
            );
            introFov = isPortrait ? 58 : 52;
          }
        } else if (pr.phase === 'count3') {
          // Angle 3: Dramatic low front-3/4 nose & front-wing orbit
          const e = easeInOutCubic(p);
          const orbitAngle = 0.42 + e * 0.72; // sweeping across right front corner
          const r = isPortrait ? 6.4 : 4.95;
          const h = 1.24 + e * 0.14;
          const ox = Math.sin(orbitAngle) * r;
          const oz = Math.cos(orbitAngle) * r;
          _camDesired.set(
            player.x + sinH * oz + rightX * ox,
            player.y + h,
            player.z + cosH * oz + rightZ * ox
          );
          _camLookDesired.set(player.x + sinH * 0.45, player.y + 0.74, player.z + cosH * 0.45);
          introFov = isPortrait ? 58 : 47;
        } else if (pr.phase === 'count2') {
          // Angle 2: Opposite side-rear sweeping hero shot showcasing halo, sidepod & rear slicks
          const e = easeInOutCubic(p);
          const orbitAngle = -1.95 - e * 0.68; // sweeping from left side toward rear-left
          const r = isPortrait ? 6.6 : 5.2;
          const h = 1.62 - e * 0.12;
          const ox = Math.sin(orbitAngle) * r;
          const oz = Math.cos(orbitAngle) * r;
          _camDesired.set(
            player.x + sinH * oz + rightX * ox,
            player.y + h,
            player.z + cosH * oz + rightZ * ox
          );
          _camLookDesired.set(player.x - sinH * 0.15, player.y + 0.85, player.z - cosH * 0.15);
          introFov = isPortrait ? 60 : 49;
        } else {
          // Angle 1: Smooth crane sweep directly into the player's normal gameplay camera position!
          const e = easeOutCubic(p);
          const sx = player.x - sinH * 10.6 - rightX * 4.4;
          const sy = player.y + 4.35;
          const sz = player.z - cosH * 10.6 - rightZ * 4.4;
          _camDesired.set(
            sx + (normalPos.x - sx) * e,
            sy + (normalPos.y - sy) * e,
            sz + (normalPos.z - sz) * e
          );
          const lStartX = player.x + sinH * 1.4;
          const lStartY = player.y + 0.88;
          const lStartZ = player.z + cosH * 1.4;
          _camLookDesired.set(
            lStartX + (normalLook.x - lStartX) * e,
            lStartY + (normalLook.y - lStartY) * e,
            lStartZ + (normalLook.z - lStartZ) * e
          );
          introFov = (isPortrait ? 58 : 54) + (baseFov - (isPortrait ? 58 : 54)) * e;
        }

        if (Math.abs(this.camera.fov - introFov) > 0.06) {
          this.camera.fov = introFov;
          this.camera.updateProjectionMatrix();
        }
        this.currentCamPos.copy(_camDesired);
        this.currentLookAt.copy(_camLookDesired);
        this.camInitialized = true;
        this.camera.position.copy(_camDesired);
        this.camera.lookAt(_camLookDesired);
        return;
      }
    }

    _camDesired.copy(normalPos);
    _camLookDesired.copy(normalLook);

    const dampK = this.cameraMode === 'tcam' || this.cameraMode === 'cockpit' ? 32 : 10;
    const alpha = !this.camInitialized || snap ? 1 : 1 - Math.exp(-dampK * dt);
    this.currentCamPos.lerp(_camDesired, alpha);
    this.currentLookAt.lerp(_camLookDesired, alpha);
    this.camInitialized = true;

    // Speed-based FOV kick for visceral velocity feel (skip projection update if unchanged)
    const targetFov = baseFov + Math.max(0, player.speed / 92) * (player.drsActive ? 14 : 9);
    const nextFov = this.camera.fov + (targetFov - this.camera.fov) * Math.min(1, dt * 7);
    if (Math.abs(nextFov - this.camera.fov) > 0.06) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle decaying trauma shake on barrier/car impacts or kerb rumble
    const kerbShake = player.onKerb && Math.abs(player.speed) > 15 ? 0.035 : 0;
    const shake = (this.camTrauma * this.camTrauma) * 0.45 + kerbShake;
    _camTarget.copy(this.currentCamPos);
    if (shake > 0.002) {
      _camTarget.x += (Math.random() - 0.5) * shake;
      _camTarget.y += (Math.random() - 0.5) * shake * 0.7;
    }

    this.camera.position.copy(_camTarget);
    this.camera.lookAt(this.currentLookAt);
  }

  private buildStandings(): StandingEntry[] {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });

    const leader = sorted[0];
    const playerCar = this.cars.find((c) => c.isPlayer) ?? leader;
    return sorted.map((c, idx) => {
      const p = normalizePointForMinimap(this.trackData, c.x, c.z);
      let gapText = 'LEADER';
      if (idx > 0 && leader) {
        const diffMeters = Math.max(0, (leader.totalProgress - c.totalProgress) * this.trackData.totalLength);
        const estSec = diffMeters / Math.max(25, Math.abs(leader.speed || 55));
        gapText = formatDelta(estSec * 1000);
      }
      const surnameRaw = c.driverName.replace(/\s*\(You\)\s*$/i, '').trim();
      const surnameParts = surnameRaw.split(/\s+/);
      const surname = (surnameParts[surnameParts.length - 1] || c.driverCode).toUpperCase();

      let relativeGapText = '—/—';
      if (!c.isPlayer && playerCar) {
        const diffMeters = (c.totalProgress - playerCar.totalProgress) * this.trackData.totalLength;
        const estSec = diffMeters / Math.max(25, Math.abs(playerCar.speed || 55));
        const absSec = Math.abs(estSec);
        relativeGapText = absSec < 0.0005 ? '0.000' : `${diffMeters >= 0 ? '-' : '+'}${absSec.toFixed(3)}`;
      }

      return {
        id: c.id,
        name: c.driverName,
        surname,
        code: c.driverCode,
        teamCode: c.teamCode,
        color: c.color,
        compound: c.compound,
        position: idx + 1,
        isPlayer: c.isPlayer,
        gapText,
        relativeGapText,
        lap: c.lap,
        progress: c.totalProgress,
        bestLapMs: c.bestLapMs,
        totalTimeMs: this.raceElapsedMs,
        finished: c.finished,
        mapX: p.x,
        mapZ: p.z,
      };
    });
  }

  private pushHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 55) return;
    this.lastHudPush = now;

    const player = this.cars.find((c) => c.isPlayer) ?? this.cars[0];
    if (!player) return;

    const standings = this.buildStandings();
    const myEntry = standings.find((s) => s.isPlayer);
    const playerInput = this.readPlayerInput();
    const mapPos = normalizePointForMinimap(this.trackData, player.x, player.z);
    const pb = this.records[this.config.circuitId]?.bestLapMs ?? null;

    const sectorTimes: [number | null, number | null, number | null] = [
      player.sectorTimes[0],
      player.sectorTimes[1],
      player.sectorTimes[2],
    ];
    const sectorStatuses: Array<'pending' | 'purple' | 'green' | 'yellow'> = sectorTimes.map((t, i) => {
      if (t === null) return 'pending';
      const best = player.bestSectorTimes[i];
      if (best === null || t <= best) return 'purple';
      if (t - best < 400) return 'green';
      return 'yellow';
    });

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(Math.abs(player.speed) * 3.6),
      gear: player.gear,
      rpm: player.rpm,
      throttle: playerInput.throttle,
      brake: playerInput.brake,
      ers: player.ers,
      ersActive: player.ersActive,
      drsAvailable: player.drsAvailable,
      drsActive: player.drsActive,
      slipstream: player.slipstream,
      offTrack: player.offTrack,
      wrongWay: player.wrongWay,
      tireTemp: [...player.tireTemp] as [number, number, number, number],
      tireWear: [...player.tireWear] as [number, number, number, number],
      lap: player.lap,
      totalLaps: this.isQualifying ? 1 : this.config.mode === 'timetrial' ? 0 : this.config.laps,
      position: myEntry?.position ?? 1,
      totalCars: this.cars.length,
      currentLapMs: player.currentLapMs,
      lastLapMs: player.lastLapMs,
      bestLapMs: player.bestLapMs,
      personalBestMs: pb,
      raceTimeMs: this.raceElapsedMs,
      countdownStage: this.countdownStage,
      preRacePhase: this.preRacePhase,
      countdownNumber: this.countdownNumber,
      assists: this.config.assists,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      musicMuted: this.audio.isMusicMuted(),
      sectorFlash: this.sectorFlash,
      sectorTimes,
      sectorStatuses,
      currentSector: player.currentSector,
      standings,
      minimapPoints: this.trackData.minimapPoints,
      playerMapPos: { x: mapPos.x, z: mapPos.z, heading: player.heading },
      finishReason: this.finishReason,
      compound: player.compound,
      isNewRecord: this.isNewRecord,
      pitOpen: this.pitOpen,
      pitWindowOpen: !this.isQualifying && this.config.mode !== 'timetrial' && isTrackInPitWindow(player.trackT),
      pitPhase: this.pitPhase,
      pitProgress:
        this.pitPhase === 'servicing'
          ? Math.max(0, Math.min(1, this.pitElapsedSec / Math.max(0.1, this.pitDurationSec)))
          : 0,
      pitElapsedSec: this.pitElapsedSec,
      pitDurationSec:
        this.pitPhase === 'servicing'
          ? this.pitDurationSec
          : estimatePitStopDurationSec(
              { frontWing: player.frontWing, rearWing: player.rearWing },
              { frontWing: this.pitQueuedFrontWing, rearWing: this.pitQueuedRearWing }
            ),
      pitStops: this.pitStops,
      lastPitStopSec: this.lastPitStopSec,
      lastPitCompound: this.lastPitCompound,
      boxQueued: this.boxQueued,
      selectedCompound: this.pitSelectedCompound,
      currentFrontWing: player.frontWing,
      currentRearWing: player.rearWing,
      queuedFrontWing: this.pitQueuedFrontWing,
      queuedRearWing: this.pitQueuedRearWing,
      weather: this.currentWetness >= 0.42 ? 'wet' : this.currentCloudCover >= 0.48 ? 'overcast' : this.config.weather,
      steerAngle: player.steerAngle,
      rainIntensity: this.rainIntensity,
      inSpray: this.playerInSpray,
      playerLockup: player.isLockingUp,
      dynamicWeather: this.config.mode !== 'timetrial' && Boolean(this.config.dynamicWeather),
      weatherLabel: this.currentWeatherLabel,
      forecastLabel: this.currentForecastLabel,
      wetness: this.currentWetness,
      ghostActive: this.ghostEnabled && Boolean(this.activeGhostLap),
      ghostDeltaMs: this.ghostEnabled ? this.ghostDeltaMs : null,
      ghostLapMs: this.activeGhostLap ? this.activeGhostLap.lapTimeMs : null,
      timeOfDay: resolveEffectiveTimeOfDay(this.config.timeOfDay, this.trackData.circuit.biome.isNight, this.config.story?.atmosphere),
      isNight: getTimeOfDayAtmosphere(
        resolveEffectiveTimeOfDay(this.config.timeOfDay, this.trackData.circuit.biome.isNight, this.config.story?.atmosphere),
        this.trackData.circuit.biome
      ).isNight,
      trackTempC: getEffectiveTrackTempC(
        resolveEffectiveTimeOfDay(this.config.timeOfDay, this.trackData.circuit.biome.isNight, this.config.story?.atmosphere),
        this.currentWetness >= 0.42 ? 'wet' : this.currentCloudCover >= 0.48 ? 'overcast' : this.config.weather
      ),
      airTempC: getTimeOfDayPerformance(
        resolveEffectiveTimeOfDay(this.config.timeOfDay, this.trackData.circuit.biome.isNight, this.config.story?.atmosphere)
      ).airTempC,
      racingLineEnabled:
        this.config.racingLine !== undefined ? this.config.racingLine : this.config.assists === 'standard',
      raceControlFlag: this.raceControl.flag,
      raceControlReason: this.raceControl.reason,
      raceControlRemainingSec: this.raceControl.remainingSec,
      raceControlTargetKmh: this.raceControl.targetSpeedKmh,
      raceControlOverDelta: this.raceControl.overDelta,
      isQualifying: this.isQualifying,
      qualifyingTargetMs: this.qualifyingTargetMs,
      qualifyingPlayerPosition: this.qualifyingPlayerPosition,
      qualifyingStandings: this.qualifyingStandings,
      replayFrameCount: this.replayRecorder.frames.length,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.keyDownBound);
    window.removeEventListener('keyup', this.keyUpBound);
    window.removeEventListener('resize', this.resizeBound);
    window.removeEventListener('blur', this.blurBound);
    document.removeEventListener('visibilitychange', this.visibilityBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.pointerDownBound);
    this.renderer.domElement.removeEventListener('wheel', this.wheelBound);
    window.removeEventListener('pointermove', this.pointerMoveBound);
    window.removeEventListener('pointerup', this.pointerUpBound);
    window.removeEventListener('pointercancel', this.pointerUpBound);

    for (const rig of this.carRigs.values()) rig.dispose();
    if (this.ghostRig) {
      this.ghostDisposeStyle?.();
      this.ghostRig.dispose();
      this.ghostRig = null;
    }
    this.photoDofPass?.dispose();
    this.photoDofPass = null;
    this.garageShowroom?.dispose();
    this.builtTrack?.dispose();
    if (this.racingLineMesh) {
      this.racingLineMesh.geometry.dispose();
      (this.racingLineMesh.material as THREE.Material).dispose();
    }
    if (this.safetyCarRig) {
      this.scene.remove(this.safetyCarRig.root);
      this.safetyCarRig.dispose();
      this.safetyCarRig = null;
    }
    if (this.rainPoints) {
      this.rainPoints.geometry.dispose();
      (this.rainPoints.material as THREE.Material).dispose();
    }
    if (this.tireSprayPoints) {
      this.tireSprayPoints.geometry.dispose();
      (this.tireSprayPoints.material as THREE.Material).dispose();
    }
    if (this.sparkMesh) {
      this.sparkMesh.geometry.dispose();
      (this.sparkMesh.material as THREE.Material).dispose();
    }
    if (this.cornerSparkGlowMesh) {
      this.cornerSparkGlowMesh.geometry.dispose();
      (this.cornerSparkGlowMesh.material as THREE.Material).dispose();
    }
    if (this.leafMesh) {
      this.leafMesh.geometry.dispose();
      (this.leafMesh.material as THREE.Material).dispose();
    }
    this.rainTex?.dispose();
    this.sprayTex?.dispose();
    this.wetGlowTex?.dispose();
    this.cornerSparkGlowTex?.dispose();
    this.trackLightConeTex?.dispose();
    this.trackLightPoolTex?.dispose();
    this.trackLightLedTex?.dispose();
    this.leafTex?.dispose();
    this.dynamicEnvTex?.dispose();
    this.envMapTex?.dispose();
    for (const refl of this.wetTailReflections.values()) {
      refl.geometry.dispose();
      (refl.material as THREE.Material).dispose();
    }
    this.wetTailReflections.clear();
    if (this.nightLightsGroup) {
      this.scene.remove(this.nightLightsGroup);
      this.nightLightsGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else (m.material as THREE.Material).dispose();
        }
      });
    }
    this.carbonTex.dispose();
    this.shadowTex.dispose();
    this.wheelRimTex.dispose();
    if (this.sharedAssets.liveryTexCache) {
      disposeLiveryTextureCache(this.sharedAssets.liveryTexCache);
    }
    this.sharedAssets.carbonBumpTex.dispose();
    this.sharedAssets.carbonNormalTex.dispose();
    this.sharedAssets.brushedMetalTex.dispose();
    this.sharedAssets.brakeRotorTex.dispose();
    this.sharedAssets.wheelFrontGeo.dispose();
    this.sharedAssets.wheelRearGeo.dispose();
    this.sharedAssets.rimFrontGeo.dispose();
    this.sharedAssets.rimRearGeo.dispose();
    this.sharedAssets.wheelCoverGeo.dispose();
    this.sharedAssets.brakeRotorGeo.dispose();
    this.sharedAssets.stripeFrontGeo.dispose();
    this.sharedAssets.stripeRearGeo.dispose();
    this.sharedAssets.nutGeo.dispose();
    this.sharedAssets.nutCollarGeo.dispose();
    this.sharedAssets.shadowPlaneGeo.dispose();
    this.sharedAssets.carbonMat.dispose();
    this.sharedAssets.rubberMat.dispose();
    this.sharedAssets.titaniumMat.dispose();
    this.sharedAssets.chromeMat.dispose();
    this.sharedAssets.brakeMat.dispose();
    this.sharedAssets.brakeRotorMat.dispose();
    this.sharedAssets.rimMat.dispose();
    this.sharedAssets.darkIntakeMat.dispose();
    this.sharedAssets.tcamYellowMat.dispose();
    this.sharedAssets.shadowMat.dispose();

    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
