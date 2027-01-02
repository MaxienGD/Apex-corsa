import { CircuitId } from './types';
import { NURBURGRING_CIRCUITS } from './nurburgringLayouts';

export interface Waypoint3D {
  x: number;
  y: number;
  z: number;
}

export interface DrsZone {
  startT: number; // normalized [0..1)
  endT: number;
}

export interface CircuitBiome {
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  groundAccent: string;
  runoffColor: string;
  asphaltTint: string;
  kerbA: string;
  kerbB: string;
  barrierColor: string;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  scenery: 'park' | 'harbor' | 'forest' | 'airfield';
  hasWater?: boolean;
  waterY?: number;
  isNight?: boolean;
}

export interface CircuitDef {
  id: CircuitId;
  name: string;
  shortName: string;
  country: string;
  countryCode: string;
  lengthLabel: string;
  corners: number;
  trackWidth: number;
  runoffWidth: number;
  defaultLaps: number;
  sampleCount: number;
  waypoints: Waypoint3D[];
  drsZones: DrsZone[];
  sectorSplits: [number, number]; // e.g. [0.33, 0.67]
  biome: CircuitBiome;
}

// Track coordinates in meters (scaled ~0.38x real F1 for tight, punchy, thrilling arcade-sim pacing)
// All loops are oriented so at t=0 cars travel roughly along -Z (towards first turn)
export const CIRCUITS: CircuitDef[] = [
  {
    id: 'monza',
    name: 'Autodromo Nazionale',
    shortName: 'Monza',
    country: 'Italy',
    countryCode: 'ITA',
    lengthLabel: '5.79 km',
    corners: 11,
    trackWidth: 16,
    runoffWidth: 9,
    defaultLaps: 3,
    sampleCount: 480,
    sectorSplits: [0.34, 0.68],
    drsZones: [
      { startT: 0.90, endT: 0.08 }, // main straight (wraps around 0)
      { startT: 0.44, endT: 0.60 }, // back straight
    ],
    waypoints: [
      { x: 0, y: 0, z: 120 },
      { x: 0, y: 0, z: -20 },
      { x: 0, y: 0, z: -155 }, // End main straight -> Rettifilo chicane
      { x: 16, y: 0.5, z: -182 },
      { x: 42, y: 1.0, z: -176 },
      { x: 88, y: 1.5, z: -215 }, // Curva Grande sweeping right
      { x: 155, y: 2.0, z: -250 },
      { x: 215, y: 1.8, z: -225 },
      { x: 235, y: 1.5, z: -175 }, // Roggia chicane
      { x: 255, y: 2.0, z: -130 },
      { x: 245, y: 2.5, z: -65 }, // Lesmo 1
      { x: 205, y: 2.0, z: -20 }, // Lesmo 2
      { x: 195, y: 0.8, z: 45 }, // Serraglio straight
      { x: 175, y: 0.2, z: 110 },
      { x: 138, y: 0.0, z: 158 }, // Ascari fast esses
      { x: 105, y: 0.2, z: 172 },
      { x: 78, y: 0.0, z: 205 },
      { x: 35, y: 0.0, z: 235 }, // Parabolica entry
      { x: -12, y: 0.0, z: 238 }, // Parabolica apex
      { x: -26, y: 0.0, z: 205 },
      { x: -12, y: 0.0, z: 168 },
    ],
    biome: {
      skyTop: '#1554a6',
      skyHorizon: '#9fd0f2',
      fogColor: '#b7d7ec',
      fogDensity: 0.00115,
      groundColor: '#486f38',
      groundAccent: '#3c5e2f',
      runoffColor: '#b9ac92',
      asphaltTint: '#2b2e35',
      kerbA: '#dc2626',
      kerbB: '#f1f5f9',
      barrierColor: '#e2e8f0',
      sunColor: '#fff0c8',
      sunIntensity: 2.7,
      sunPos: [180, 165, 95],
      hemiSky: '#9bd0fb',
      hemiGround: '#544a38',
      hemiIntensity: 1.0,
      scenery: 'park',
    },
  },
  {
    id: 'monaco',
    name: 'Circuit de Monaco',
    shortName: 'Monaco',
    country: 'Monaco',
    countryCode: 'MON',
    lengthLabel: '3.34 km',
    corners: 19,
    trackWidth: 13.5,
    runoffWidth: 3.4,
    defaultLaps: 3,
    sampleCount: 540,
    sectorSplits: [0.33, 0.68],
    drsZones: [{ startT: 0.91, endT: 0.06 }],
    waypoints: [
      // Main Straight (Quai Albert 1er -> Sainte-Devote)
      { x: 0, y: 0.8, z: 118 },
      { x: 0, y: 0.8, z: 18 },
      { x: 0, y: 0.8, z: -86 },
      // T1 Sainte-Devote (sharp right)
      { x: 18, y: 2.0, z: -120 },
      // T2 Beau Rivage climb
      { x: 58, y: 6.4, z: -136 },
      { x: 108, y: 11.4, z: -146 },
      // T3 Massenet -> T4 Casino Square plateau
      { x: 148, y: 13.8, z: -158 },
      { x: 188, y: 14.0, z: -146 },
      { x: 204, y: 12.6, z: -116 },
      // T5 Mirabeau Haute descending
      { x: 222, y: 9.2, z: -98 },
      { x: 256, y: 6.2, z: -102 },
      // T6 Grand Hotel (Fairmont) Hairpin
      { x: 278, y: 4.0, z: -76 },
      { x: 256, y: 2.6, z: -48 },
      // T7 Mirabeau Bas -> T8 Portier onto Mediterranean waterfront
      { x: 224, y: 1.4, z: -38 },
      { x: 214, y: 0.8, z: -2 },
      // T9 Louis II Harbor Tunnel sweeping straight
      { x: 196, y: 0.8, z: 46 },
      { x: 168, y: 0.8, z: 88 },
      { x: 136, y: 0.8, z: 116 },
      // T10-T11 Nouvelle Chicane (burst out of tunnel onto harborfront)
      { x: 112, y: 0.8, z: 122 },
      { x: 96, y: 0.8, z: 138 },
      // T12 Tabac -> T13-T16 Piscine (Swimming Pool esses along Port Hercule)
      { x: 80, y: 0.8, z: 158 },
      { x: 71, y: 0.8, z: 176 },
      { x: 74, y: 0.8, z: 200 },
      { x: 62, y: 0.8, z: 222 },
      // T17 La Rascasse hairpin around harbor cafe
      { x: 36, y: 0.8, z: 234 },
      { x: 6, y: 0.8, z: 224 },
      // T18-T19 Anthony Noghes onto pit straight
      { x: -16, y: 0.8, z: 196 },
      { x: -12, y: 0.8, z: 158 },
    ],
    biome: {
      skyTop: '#0a4fa0',
      skyHorizon: '#8fd2f5',
      fogColor: '#a8d6ec',
      fogDensity: 0.00085,
      groundColor: '#506f46',
      groundAccent: '#3d5a36',
      runoffColor: '#8d9297',
      asphaltTint: '#252930',
      kerbA: '#d91c2b',
      kerbB: '#f1f5f9',
      barrierColor: '#e2e8f0',
      sunColor: '#ffefc2',
      sunIntensity: 2.25,
      sunPos: [-175, 175, 130],
      hemiSky: '#7cc9f7',
      hemiGround: '#3d4a3d',
      hemiIntensity: 0.68,
      scenery: 'harbor',
      hasWater: true,
      waterY: -1.6,
    },
  },
  {
    id: 'spa',
    name: 'Circuit de Spa-Francorchamps',
    shortName: 'Spa',
    country: 'Belgium',
    countryCode: 'BEL',
    lengthLabel: '7.00 km',
    corners: 19,
    trackWidth: 16.0,
    runoffWidth: 5.2,
    defaultLaps: 2,
    sampleCount: 580,
    sectorSplits: [0.32, 0.69],
    drsZones: [
      { startT: 0.25, endT: 0.36 }, // Kemmel straight
      { startT: 0.91, endT: 0.04 }, // Start/Finish straight
    ],
    waypoints: [
      // Start/Finish straight heading -Z toward La Source
      { x: 0, y: 2.0, z: 96 },
      { x: 0, y: 1.0, z: 0 },
      { x: 0, y: 0.2, z: -80 },
      // T1 La Source (sharp iconic right hairpin)
      { x: 14, y: -0.2, z: -112 },
      { x: 40, y: -0.8, z: -114 },
      { x: 68, y: -1.8, z: -98 },
      // Downhill blast toward Eau Rouge compression
      { x: 98, y: -5.4, z: -114 },
      // T2 Eau Rouge dip
      { x: 122, y: -7.2, z: -148 },
      // T3-T4 Raidillon steep iconic climb over blind crest
      { x: 132, y: 1.5, z: -194 },
      { x: 148, y: 11.8, z: -240 },
      { x: 170, y: 17.6, z: -282 },
      // Kemmel Straight (long flat-out DRS blast)
      { x: 204, y: 18.8, z: -332 },
      { x: 236, y: 18.2, z: -376 },
      // T5-T7 Les Combes -> Malmedy (sweeping right-left-right)
      { x: 278, y: 16.6, z: -396 },
      { x: 306, y: 14.8, z: -366 },
      { x: 320, y: 13.0, z: -330 },
      { x: 332, y: 10.6, z: -290 },
      // T8 Bruxelles (long descending hairpin right)
      { x: 318, y: 6.2, z: -236 },
      { x: 272, y: 3.4, z: -206 },
      // Run toward Pouhon
      { x: 226, y: 2.0, z: -192 },
      // T10-T11 Pouhon (Double Gauche — thrilling high-speed double-left)
      { x: 196, y: 0.2, z: -142 },
      { x: 214, y: -1.8, z: -84 },
      { x: 256, y: -2.4, z: -38 },
      // T12-T14 Campus & Stavelot complex
      { x: 282, y: -1.8, z: 22 },
      { x: 256, y: -0.8, z: 74 },
      { x: 214, y: 0.0, z: 114 },
      // T15 Courbe Paul Frere
      { x: 178, y: 0.4, z: 152 },
      // T16-T17 Blanchimont (flat-out legendary left curve)
      { x: 144, y: 0.8, z: 198 },
      { x: 96, y: 1.4, z: 228 },
      // T18-T19 Bus Stop Chicane onto Start/Finish straight
      { x: 46, y: 2.0, z: 230 },
      { x: 10, y: 2.1, z: 206 },
      { x: -12, y: 2.1, z: 164 },
      { x: -4, y: 2.0, z: 132 },
    ],
    biome: {
      skyTop: '#234a70',
      skyHorizon: '#b9ccd9',
      fogColor: '#b7c9d6',
      fogDensity: 0.00125,
      groundColor: '#2d5232',
      groundAccent: '#234127',
      runoffColor: '#b1a690',
      asphaltTint: '#252930',
      kerbA: '#dc2626',
      kerbB: '#facc15',
      barrierColor: '#e2e8f0',
      sunColor: '#fff3da',
      sunIntensity: 2.45,
      sunPos: [145, 138, -125],
      hemiSky: '#a7c8e2',
      hemiGround: '#2f3d28',
      hemiIntensity: 0.9,
      scenery: 'forest',
    },
  },
  {
    id: 'silverstone',
    name: 'Silverstone Grand Prix',
    shortName: 'Silverstone',
    country: 'Great Britain',
    countryCode: 'GBR',
    lengthLabel: '5.89 km',
    corners: 18,
    trackWidth: 16.0,
    runoffWidth: 6.2,
    defaultLaps: 3,
    sampleCount: 540,
    sectorSplits: [0.33, 0.66],
    drsZones: [
      { startT: 0.21, endT: 0.30 }, // Wellington straight
      { startT: 0.72, endT: 0.82 }, // Hangar straight
    ],
    waypoints: [
      // Hamilton Straight (start/finish along -Z toward Abbey)
      { x: 0, y: 0.0, z: 121 },
      { x: 0, y: 0.0, z: 37 },
      // T1 Abbey -> T2 Farm
      { x: 0, y: 0.4, z: -41 },
      { x: 60, y: 0.8, z: -85 },
      // T3 Village -> T4 The Loop -> T5 Aintree
      { x: 115, y: 1.0, z: -143 },
      { x: 191, y: 0.8, z: -159 },
      { x: 175, y: 0.5, z: -244 },
      // Wellington Straight (DRS)
      { x: 30, y: 0.3, z: -246 },
      // T6 Brooklands -> T7 Luffield hairpin -> T8 Woodcote
      { x: -113, y: 0.0, z: -239 },
      { x: -143, y: 0.0, z: -166 },
      { x: -200, y: 0.0, z: -168 },
      { x: -196, y: 0.2, z: -262 },
      // National Pits Straight (old start/finish)
      { x: -78, y: 0.5, z: -375 },
      // T9 Copse (fast right)
      { x: 28, y: 0.9, z: -455 },
      { x: 104, y: 1.0, z: -416 },
      // T10-T11 Maggotts -> T12-T13 Becketts -> T14 Chapel complex
      { x: 175, y: 0.8, z: -322 },
      { x: 225, y: 0.5, z: -290 },
      { x: 237, y: 0.3, z: -223 },
      { x: 292, y: 0.5, z: -198 },
      { x: 281, y: 0.6, z: -127 },
      // Hangar Straight (DRS)
      { x: 283, y: 0.2, z: 21 },
      // T15 Stowe (sweeping right)
      { x: 285, y: 0.0, z: 193 },
      { x: 228, y: 0.0, z: 212 },
      // T16 Vale -> T17-T18 Club onto Hamilton Straight
      { x: 154, y: 0.0, z: 163 },
      { x: 101, y: 0.0, z: 154 },
      { x: 64, y: 0.0, z: 200 },
      { x: 7, y: 0.0, z: 191 },
    ],
    biome: {
      skyTop: '#1d5da8',
      skyHorizon: '#c5dced',
      fogColor: '#c7d9e6',
      fogDensity: 0.00095,
      groundColor: '#3f7337',
      groundAccent: '#315d2b',
      runoffColor: '#cbbba0',
      asphaltTint: '#252930',
      kerbA: '#0b4ea2',
      kerbB: '#f8fafc',
      barrierColor: '#e2e8f0',
      sunColor: '#fff6e0',
      sunIntensity: 2.55,
      sunPos: [185, 165, 145],
      hemiSky: '#a8d1f5',
      hemiGround: '#3d5731',
      hemiIntensity: 0.88,
      scenery: 'airfield',
    },
  },
  {
    id: 'suzuka',
    name: 'Suzuka International',
    shortName: 'Suzuka',
    country: 'Japan',
    countryCode: 'JPN',
    lengthLabel: '5.81 km',
    corners: 18,
    trackWidth: 14.5,
    runoffWidth: 3.6,
    defaultLaps: 3,
    sampleCount: 620,
    sectorSplits: [0.34, 0.72],
    drsZones: [
      { startT: 0.94, endT: 0.05 }, // main straight (wraps around start/finish)
    ],
    waypoints: [
      // Main Straight (travels -Z toward First Turn, pit lane on +X right)
      { x: 0, y: 2.8, z: 100 },
      { x: 0, y: 1.6, z: 5 },
      { x: 0, y: 0.4, z: -92 },
      // T1-T2 First Curve (fast sweeping double-right)
      { x: 22, y: 0.0, z: -140 },
      { x: 70, y: 0.0, z: -144 },
      { x: 104, y: 0.4, z: -108 },
      // T3-T6 Iconic 'S' Curves (flowing climbing esses)
      { x: 100, y: 1.2, z: -64 },
      { x: 124, y: 2.0, z: -26 },
      { x: 108, y: 2.8, z: 14 },
      { x: 136, y: 3.6, z: 54 },
      { x: 120, y: 4.4, z: 92 },
      // T7 Dunlop Curve (sweeping uphill left toward Degner)
      { x: 146, y: 5.0, z: 126 },
      { x: 194, y: 4.4, z: 136 },
      // T8 Degner 1 (fast right)
      { x: 242, y: 3.2, z: 130 },
      { x: 280, y: 1.8, z: 120 },
      // T9 Degner 2 (tight right diving downhill toward Crossover Bridge underpass)
      { x: 308, y: 0.5, z: 146 },
      { x: 284, y: 0.0, z: 180 },
      // Underpass (SINGLE CROSSING POINT at x=255, z=212, y=0.0)
      { x: 255, y: 0.0, z: 212 },
      { x: 222, y: 0.0, z: 262 },
      // T10-T11 Hairpin
      { x: 184, y: 0.4, z: 306 },
      { x: 178, y: 0.6, z: 340 },
      { x: 208, y: 0.8, z: 358 },
      { x: 248, y: 1.2, z: 334 },
      // T12 200R (sweeping high-speed arc wide outside toward Spoon)
      { x: 302, y: 2.2, z: 320 },
      { x: 366, y: 3.4, z: 344 },
      { x: 422, y: 4.4, z: 384 },
      // T13-T14 Spoon Curve (iconic wide double-left bowl)
      { x: 472, y: 4.8, z: 400 },
      { x: 492, y: 4.8, z: 356 },
      { x: 448, y: 5.2, z: 314 },
      // Back Straight (West Straight) climbing cleanly onto CROSSOVER BRIDGE (y = +9.4m)
      { x: 386, y: 7.4, z: 278 },
      { x: 318, y: 9.1, z: 244 },
      { x: 255, y: 9.4, z: 212 }, // OVERPASS (+9.4m above underpass)
      { x: 200, y: 8.2, z: 180 },
      // T15 130R (legendary fast left descending toward Casio Triangle)
      { x: 146, y: 5.4, z: 162 },
      { x: 102, y: 3.6, z: 174 },
      // T16-T18 Casio Triangle chicane
      { x: 72, y: 3.0, z: 182 },
      { x: 46, y: 3.0, z: 160 },
      { x: 14, y: 3.0, z: 156 },
      { x: 0, y: 2.9, z: 138 },
    ],
    biome: {
      skyTop: '#16529c',
      skyHorizon: '#b9daf2',
      fogColor: '#c3dced',
      fogDensity: 0.0009,
      groundColor: '#3e6e35',
      groundAccent: '#2f5728',
      runoffColor: '#b7b0a0',
      asphaltTint: '#262a32',
      kerbA: '#d91c2b',
      kerbB: '#f8fafc',
      barrierColor: '#f1f5f9',
      sunColor: '#fff4da',
      sunIntensity: 2.65,
      sunPos: [210, 175, 110],
      hemiSky: '#a8d4f8',
      hemiGround: '#3d4f32',
      hemiIntensity: 0.92,
      scenery: 'forest',
    },
  },
  {
    id: 'interlagos',
    name: 'Autódromo José Carlos Pace',
    shortName: 'Interlagos',
    country: 'Brazil',
    countryCode: 'BRA',
    lengthLabel: '4.31 km',
    corners: 15,
    trackWidth: 14.5,
    runoffWidth: 3.4,
    defaultLaps: 3,
    sampleCount: 600,
    sectorSplits: [0.27, 0.72],
    drsZones: [
      { startT: 0.16, endT: 0.29 }, // Reta Oposta (T3 -> T4)
      { startT: 0.89, endT: 0.05 }, // Reta dos Boxes (T15 -> T1 wrapping start/finish)
    ],
    waypoints: [
      // Start/Finish Straight (Reta dos Boxes) running counter-clockwise down-left toward T1
      { x: -102, y: 10.8, z: -64 },
      { x: -158, y: 12.6, z: -30 },
      { x: -206, y: 13.0, z: -2 },   // Speed trap crest (max 751.9m)
      // T1 (S do Senna entry — sharp left diving downhill)
      { x: -229, y: 11.6, z: 22 },
      { x: -218, y: 9.8, z: 48 },
      // T2 (S do Senna right)
      { x: -188, y: 8.2, z: 62 },
      { x: -176, y: 7.4, z: 90 },
      // T3 (Curva do Sol — sweeping long left onto Reta Oposta)
      { x: -178, y: 6.8, z: 120 },
      { x: -146, y: 6.0, z: 148 },
      // Reta Oposta (DRS Zone 1 straight heading +X right)
      { x: -70, y: 4.4, z: 152 },
      { x: 20, y: 2.8, z: 152 },
      { x: 104, y: 1.6, z: 152 },
      // T4 (Descida do Lago — fast left sweeping down into bowl)
      { x: 148, y: 0.6, z: 130 },
      { x: 152, y: 0.0, z: 88 },    // Valley min (738.9m)
      // T5 (long sweeping right-to-left climbing back up infield)
      { x: 128, y: 0.8, z: 54 },
      { x: 66, y: 2.4, z: 36 },
      { x: -6, y: 4.0, z: 14 },
      // T6 (Ferradura — sweeping right hairpin)
      { x: -50, y: 5.2, z: -14 },
      { x: -58, y: 6.8, z: -50 },
      // T7 (Laranjinha — sweeping right back toward center-top)
      { x: -34, y: 8.6, z: -82 },
      { x: 14, y: 9.4, z: -96 },
      // T8 (Pinheirinho entry — smooth iconic right going down)
      { x: 52, y: 9.6, z: -96 },
      { x: 66, y: 8.4, z: -64 },
      // T9 (Pinheirinho apex — sweeping left loop)
      { x: 64, y: 7.0, z: -22 },
      { x: 96, y: 6.4, z: -14 },
      { x: 122, y: 7.4, z: -44 },
      // Climb toward T10 (Bico de Pato)
      { x: 138, y: 8.2, z: -76 },
      { x: 170, y: 8.6, z: -96 },
      // T10 (Bico de Pato — iconic tight right hairpin)
      { x: 196, y: 8.0, z: -76 },
      { x: 186, y: 6.8, z: -52 },
      { x: 164, y: 5.8, z: -34 },
      // T11 (Mergulho — swooping fast left downhill dip)
      { x: 148, y: 4.2, z: -8 },
      { x: 164, y: 3.6, z: 20 },
      // T12 (Junção — sharp left climbing out onto Subida dos Boxes)
      { x: 208, y: 3.1, z: 36 },
      { x: 252, y: 3.6, z: 34 },
      // T13 (Subida dos Boxes — flat-out sweeping climb)
      { x: 270, y: 6.6, z: -10 },
      { x: 256, y: 9.4, z: -78 },
      // T14 (Café — high-speed left cresting onto straight)
      { x: 218, y: 11.6, z: -138 },
      { x: 146, y: 11.2, z: -146 },
      // T15 (Arquibancadas gentle left onto main straight)
      { x: 58, y: 10.6, z: -140 },
      { x: -16, y: 10.4, z: -116 },
    ],
    biome: {
      skyTop: '#0d56a6',
      skyHorizon: '#9bd2f5',
      fogColor: '#b7daf0',
      fogDensity: 0.00085,
      groundColor: '#3f7634',
      groundAccent: '#2e5c26',
      runoffColor: '#8d9297',
      asphaltTint: '#252930',
      kerbA: '#009739',
      kerbB: '#fedd00',
      barrierColor: '#f1f5f9',
      sunColor: '#fff2cf',
      sunIntensity: 2.75,
      sunPos: [-190, 185, 115],
      hemiSky: '#9ad0fb',
      hemiGround: '#3d5830',
      hemiIntensity: 0.94,
      scenery: 'park',
    },
  },
  {
    id: 'montreal',
    name: 'Circuit Gilles-Villeneuve',
    shortName: 'Montreal',
    country: 'Canada',
    countryCode: 'CAN',
    lengthLabel: '4.36 km',
    corners: 14,
    trackWidth: 14.5,
    runoffWidth: 3.1,
    defaultLaps: 3,
    sampleCount: 620,
    sectorSplits: [0.42, 0.69],
    drsZones: [
      { startT: 0.49, endT: 0.58 }, // Back straight (T7 -> T8)
      { startT: 0.77, endT: 0.91 }, // Droit du Casino (Casino Straight)
      { startT: 0.97, endT: 0.08 }, // Main start/finish straight
    ],
    waypoints: [
      // Start/Finish straight heading LEFT (-X) toward Virage Senna (T1-T2)
      { x: -16, y: 0.2, z: 68 },
      { x: -102, y: 0.2, z: 68 },
      { x: -182, y: 0.3, z: 68 },
      // T1 (subtle left entry dip) -> T2 (Virage Senna clockwise hairpin right)
      { x: -222, y: 0.5, z: 80 },
      { x: -258, y: 0.6, z: 98 },
      { x: -292, y: 0.5, z: 84 },
      { x: -296, y: 0.3, z: 44 },
      { x: -266, y: 0.2, z: 10 },
      // Approach along northern shore toward T3-T4 chicane
      { x: -214, y: 0.2, z: -26 },
      { x: -170, y: 0.2, z: -56 },
      // T3 (right) -> T4 (left) chicane
      { x: -144, y: 0.2, z: -56 },
      { x: -116, y: 0.2, z: -42 },
      { x: -86, y: 0.2, z: -54 },
      // Fast T5 left sweeper along Saint Lawrence shore
      { x: -50, y: 0.2, z: -88 },
      { x: -8, y: 0.2, z: -102 },
      // Approach toward T6-T7 chicane
      { x: 30, y: 0.2, z: -94 },
      // T6 (right) -> T7 (left) chicane
      { x: 56, y: 0.2, z: -98 },
      { x: 72, y: 0.2, z: -120 },
      { x: 108, y: 0.2, z: -128 },
      // Fast back straight heading +X/+Z toward T8-T9
      { x: 158, y: 0.2, z: -116 },
      { x: 222, y: 0.2, z: -96 },
      // T8 (right) -> T9 (left) chicane near yellow Concorde overpass
      { x: 254, y: 0.2, z: -78 },
      { x: 262, y: 0.2, z: -44 },
      { x: 288, y: 0.2, z: -22 },
      // Long flat-out DRS run toward L'Épingle Hairpin (T10)
      { x: 326, y: 0.2, z: 4 },
      { x: 374, y: 0.2, z: 32 },
      // T10 (The Hairpin / L'Épingle — wide 180° clockwise right)
      { x: 416, y: 0.3, z: 54 },
      { x: 424, y: 0.3, z: 86 },
      { x: 392, y: 0.3, z: 102 },
      // T11 gentle kink exiting hairpin onto Droit du Casino
      { x: 346, y: 0.2, z: 98 },
      // Droit du Casino (Casino Straight — ultra-fast DRS & Speed Trap heading -X)
      { x: 266, y: 0.2, z: 104 },
      { x: 186, y: 0.2, z: 104 },
      { x: 112, y: 0.2, z: 104 },
      // T13 (right) -> T14 (left) Wall of Champions final chicane
      { x: 84, y: 0.2, z: 98 },
      { x: 64, y: 0.2, z: 76 },
      { x: 30, y: 0.2, z: 68 },
    ],
    biome: {
      skyTop: '#16529e',
      skyHorizon: '#a4d3f5',
      fogColor: '#b9daf2',
      fogDensity: 0.0008,
      groundColor: '#3f7337',
      groundAccent: '#2e5829',
      runoffColor: '#b9a684',
      asphaltTint: '#282d35',
      kerbA: '#d91f26',
      kerbB: '#f8fafc',
      barrierColor: '#e5e7eb',
      sunColor: '#fff4d6',
      sunIntensity: 2.75,
      sunPos: [185, 195, 130],
      hemiSky: '#a2d2fb',
      hemiGround: '#3d5832',
      hemiIntensity: 0.96,
      scenery: 'park',
    },
  },
  {
    id: 'singapore',
    name: 'Marina Bay Street Circuit',
    shortName: 'Singapore',
    country: 'Singapore',
    countryCode: 'SGP',
    lengthLabel: '4.94 km',
    corners: 19,
    trackWidth: 14.5,
    runoffWidth: 3.4,
    defaultLaps: 3,
    sampleCount: 560,
    sectorSplits: [0.33, 0.67],
    drsZones: [
      { startT: 0.91, endT: 0.06 }, // Pit straight under floodlights
      { startT: 0.17, endT: 0.30 }, // Raffles Blvd DRS blast
      { startT: 0.56, endT: 0.70 }, // Esplanade waterfront straight
    ],
    waypoints: [
      // Pit Straight (heading -Z with Marina Bay Sands across the water to the right!)
      { x: 0, y: 0.4, z: 96 },
      { x: 0, y: 0.4, z: 6 },
      { x: 0, y: 0.4, z: -92 },
      // T1-T3 Sheares complex (sharp left, sweeping right, fast exit left)
      { x: -18, y: 0.4, z: -136 },
      { x: -56, y: 0.4, z: -146 },
      { x: -88, y: 0.4, z: -120 },
      // T5 -> Raffles Blvd long fast DRS blast heading west
      { x: -140, y: 0.4, z: -134 },
      { x: -214, y: 0.4, z: -130 },
      { x: -268, y: 0.4, z: -102 },
      // T7 Memorial left hairpin
      { x: -278, y: 0.4, z: -56 },
      { x: -242, y: 0.4, z: -18 },
      // St Andrew's Road running past the green Padang lawn & City Hall colonnade
      { x: -206, y: 0.4, z: 16 },
      { x: -222, y: 0.4, z: 68 },
      { x: -208, y: 0.4, z: 118 },
      // T10-T12 Anderson Bridge chicane curving onto Esplanade Drive
      { x: -168, y: 0.4, z: 158 },
      { x: -122, y: 0.4, z: 174 },
      // Esplanade Drive fast waterfront straight facing Marina Bay skyline!
      { x: -64, y: 0.4, z: 204 },
      { x: -4, y: 0.4, z: 218 },
      { x: 52, y: 0.4, z: 206 },
      // T16-T18 Bayfront Waterfront stadium sweep framing Helix & MBS
      { x: 76, y: 0.4, z: 174 },
      { x: 58, y: 0.4, z: 146 },
      { x: 28, y: 0.4, z: 142 },
      { x: 2, y: 0.4, z: 128 },
    ],
    biome: {
      skyTop: '#07142b',
      skyHorizon: '#142c52',
      fogColor: '#0c1c36',
      fogDensity: 0.001,
      groundColor: '#131d2b',
      groundAccent: '#0f172a',
      runoffColor: '#334155',
      asphaltTint: '#202632',
      kerbA: '#ef4444',
      kerbB: '#f8fafc',
      barrierColor: '#cbd5e1',
      sunColor: '#93c5fd',
      sunIntensity: 0.92,
      sunPos: [150, 145, 95],
      hemiSky: '#3b82f6',
      hemiGround: '#1e293b',
      hemiIntensity: 0.62,
      scenery: 'harbor',
      hasWater: true,
      waterY: -0.25,
      isNight: true,
    },
  },
  {
    id: 'mugello',
    name: 'Autodromo Internazionale del Mugello',
    shortName: 'Mugello',
    country: 'Italy',
    countryCode: 'ITA',
    lengthLabel: '5.25 km',
    corners: 15,
    trackWidth: 14.5,
    runoffWidth: 3.6,
    defaultLaps: 3,
    sampleCount: 640,
    sectorSplits: [0.34, 0.67],
    drsZones: [
      { startT: 0.90, endT: 0.08 }, // Iconic cresting main straight (Bucine -> San Donato)
    ],
    waypoints: [
      // Start/Finish straight (Rettifilo Principal) cresting gently toward T1 San Donato
      { x: -10.9, y: 5.4, z: -5.1 },
      { x: 81.4, y: 6.2, z: 38.3 },
      { x: 167.4, y: 7.6, z: 78.8 },
      { x: 228, y: 6.2, z: 107.3 },
      // T1 San Donato (sweeping downhill right hairpin)
      { x: 261.9, y: 4.4, z: 143.2 },
      { x: 255.7, y: 3.8, z: 180 },
      { x: 216.7, y: 4, z: 197.1 },
      { x: 172.5, y: 4.8, z: 182.9 },
      // T2 Luco (sweeping left)
      { x: 135.4, y: 6, z: 163.2 },
      { x: 103.4, y: 6.8, z: 174.7 },
      // T3 Poggio Secco (fast uphill right)
      { x: 71.5, y: 7.8, z: 186.2 },
      { x: 37, y: 8.2, z: 165.5 },
      // Fast link to Materassi
      { x: -17.7, y: 7.4, z: 122.1 },
      { x: -65.1, y: 6.8, z: 86.5 },
      // T4 Materassi (left) -> T5 Borgo San Lorenzo (right)
      { x: -103.6, y: 6.4, z: 83.9 },
      { x: -140.3, y: 6, z: 82.1 },
      { x: -165.2, y: 5.2, z: 50.4 },
      // Fast descent toward Casanova-Savelli
      { x: -196.7, y: 3.2, z: 4.7 },
      { x: -228, y: 1.4, z: -32.2 },
      // T6 Casanova (sweeping right downhill)
      { x: -253.8, y: 0.2, z: -62 },
      { x: -272.4, y: 0, z: -92.9 },
      // T7 Savelli (swooping left at bottom of valley)
      { x: -302.6, y: 0.8, z: -122.6 },
      { x: -334.7, y: 2.2, z: -153.1 },
      // T8 ARRABBIATA 1 (iconic uphill sweeping right)
      { x: -355.3, y: 5.4, z: -193.8 },
      { x: -342.1, y: 8.8, z: -240.6 },
      { x: -299, y: 11.8, z: -271.2 },
      // Uphill connector into Arrabbiata 2
      { x: -248.2, y: 13.8, z: -280.4 },
      // T9 ARRABBIATA 2 (iconic blind cresting uphill sweeping right)
      { x: -195.3, y: 15.2, z: -275.4 },
      { x: -142.1, y: 15, z: -257 },
      // Fast cresting run to Scarperia-Palagio
      { x: -80.4, y: 13.8, z: -223.6 },
      { x: -22.4, y: 12.2, z: -191.8 },
      // T10 Scarperia (right)
      { x: -3, y: 11, z: -162.8 },
      // T11 Palagio (left)
      { x: 19.1, y: 10.2, z: -139.1 },
      { x: 60.7, y: 9, z: -119.5 },
      { x: 106.8, y: 7.6, z: -100 },
      // T12 Correntaio (iconic sweeping right hairpin)
      { x: 143.2, y: 6, z: -74.1 },
      { x: 142.3, y: 5.4, z: -34.7 },
      { x: 108.6, y: 5.6, z: -24 },
      { x: 67, y: 6, z: -43.6 },
      // T13 Biondetti 1 (right) -> T14 Biondetti 2 (left)
      { x: 37.7, y: 6.6, z: -70.7 },
      { x: 1.6, y: 6.4, z: -83.2 },
      { x: -39.8, y: 5.8, z: -93.9 },
      // Fast infield straight toward Bucine
      { x: -94.1, y: 5, z: -119.5 },
      { x: -148.4, y: 4.2, z: -145 },
      // T15 Bucine (sweeping left onto main straight)
      { x: -195.9, y: 3.6, z: -151.9 },
      { x: -218.6, y: 3.4, z: -127.2 },
      { x: -200.9, y: 3.8, z: -94.6 },
      { x: -123, y: 4.6, z: -57.9 },
    ],
    biome: {
      skyTop: '#1658a8',
      skyHorizon: '#a8d6f6',
      fogColor: '#c3dff2',
      fogDensity: 0.00078,
      groundColor: '#567c3b',
      groundAccent: '#788846',
      runoffColor: '#c4b18e',
      asphaltTint: '#252930',
      kerbA: '#cd212a',
      kerbB: '#f8fafc',
      barrierColor: '#f1f5f9',
      sunColor: '#fff2cf',
      sunIntensity: 2.8,
      sunPos: [180, 190, 110],
      hemiSky: '#a4d4fa',
      hemiGround: '#546638',
      hemiIntensity: 0.96,
      scenery: 'park',
    },
  },
  ...NURBURGRING_CIRCUITS,
];

export function getCircuitById(id: CircuitId): CircuitDef {
  return CIRCUITS.find((c) => c.id === id) ?? CIRCUITS[0];
}
