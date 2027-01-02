import type { CircuitDef } from './circuits';

export const NURBURGRING_IDS = [
  'nurburgring_gp',
  'nurburgring_sprint',
  'nurburgring_nordschleife',
  'nurburgring_combined',
  'nurburgring_sudschleife',
  'nurburgring_betonschleife',
  'nurburgring_gesamtstrecke',
] as const;

export type NurburgringCircuitId = (typeof NURBURGRING_IDS)[number];

export function isNurburgringId(id: string): id is NurburgringCircuitId {
  return (NURBURGRING_IDS as readonly string[]).includes(id);
}

export interface NurburgringLayoutMeta {
  id: NurburgringCircuitId;
  tabLabel: string;
  tag: string;
  era: string;
  note: string;
}

export const NURBURGRING_LAYOUT_META: ReadonlyArray<NurburgringLayoutMeta> = [
  { id: 'nurburgring_gp', tabLabel: 'GP-Strecke', tag: 'F1 GP', era: '1984–Now', note: 'Modern Grand Prix circuit' },
  { id: 'nurburgring_sprint', tabLabel: 'GP Sprint', tag: 'Sprint', era: 'DTM / F3', note: 'Short Arena shortcut' },
  { id: 'nurburgring_nordschleife', tabLabel: 'Nordschleife', tag: 'Green Hell', era: '1927–Now', note: '20.8 km Eifel mountain loop' },
  { id: 'nurburgring_combined', tabLabel: '24h Combined', tag: '24H', era: 'Endurance', note: 'GP-Strecke + Nordschleife' },
  { id: 'nurburgring_sudschleife', tabLabel: 'Südschleife', tag: 'Historic', era: '1927–1982', note: 'Southern Eifel forest loop' },
  { id: 'nurburgring_betonschleife', tabLabel: 'Betonschleife', tag: 'Classic', era: '1927–1982', note: 'Concrete Start-Finish loop' },
  { id: 'nurburgring_gesamtstrecke', tabLabel: 'Gesamtstrecke', tag: 'Full 1927', era: '1927–1982', note: 'Nordschleife + Südschleife' },
];

const EIFEL_BIOME = {
  skyTop: '#244b7a',
  skyHorizon: '#b4c9dc',
  fogColor: '#bccad8',
  fogDensity: 0.00068,
  groundColor: '#3a5832',
  groundAccent: '#4b6c3c',
  runoffColor: '#8d928e',
  asphaltTint: '#23262b',
  kerbA: '#dc2626',
  kerbB: '#f8fafc',
  barrierColor: '#e2e8f0',
  sunColor: '#fff1d2',
  sunIntensity: 2.55,
  sunPos: [160, 175, 130] as [number, number, number],
  hemiSky: '#a8c6e8',
  hemiGround: '#334631',
  hemiIntensity: 0.88,
  scenery: 'forest' as const,
};

const EIFEL_LONG_BIOME = {
  ...EIFEL_BIOME,
  fogDensity: 0.00038,
};

const BETON_BIOME = {
  ...EIFEL_BIOME,
  asphaltTint: '#55585e', // iconic aged historic concrete Zielschleife surface
  runoffColor: '#7c8277',
};

// Shared authentic Nordschleife loop (world-space, counter-clockwise from T13/Döttinger Höhe)
// Lowest valley Ex-Mühle y = 0.0m, highest peak Hohe Acht y = 26.0m
const NORDSCHLEIFE_CORE: Array<{ x: number; y: number; z: number }> = [
  // Hatzenbach winding forest S-bends
  { x: -165, y: 12.2, z: 225 },
  { x: -245, y: 11.4, z: 245 },
  { x: -325, y: 10.6, z: 205 },
  { x: -405, y: 11.8, z: 165 },
  // Hocheichen & Quiddelbacher Höhe
  { x: -485, y: 14.0, z: 95 },
  { x: -555, y: 16.5, z: -5 },
  // Flugplatz (high-speed blind crest!)
  { x: -610, y: 19.2, z: -125 },
  { x: -640, y: 18.0, z: -245 },
  // Schwedenkreuz fast sweeping left-right
  { x: -655, y: 15.6, z: -365 },
  { x: -690, y: 12.8, z: -475 },
  // Aremberg (fast sweeping right -> plummeting Fuchsröhre)
  { x: -725, y: 10.2, z: -575 },
  { x: -670, y: 7.4, z: -660 },
  // Fuchsröhre (fast plunge & compression)
  { x: -585, y: 4.5, z: -725 },
  { x: -510, y: 5.8, z: -805 },
  // Adenauer Forst (technical forest S)
  { x: -460, y: 8.6, z: -895 },
  { x: -410, y: 10.2, z: -975 },
  // Metzgesfeld
  { x: -325, y: 11.0, z: -1025 },
  { x: -235, y: 10.0, z: -1075 },
  // Kallenhard
  { x: -165, y: 7.5, z: -1150 },
  { x: -95, y: 4.8, z: -1215 },
  // Wehrseifen & Breidscheid descent
  { x: 0, y: 2.2, z: -1245 },
  { x: 105, y: 0.8, z: -1225 },
  // Ex-Mühle (lowest valley point at Adenau bridge!)
  { x: 205, y: 0.0, z: -1205 },
  { x: 300, y: 2.8, z: -1195 },
  // Bergwerk (iconic right-hander leading into long climb)
  { x: 385, y: 6.4, z: -1170 },
  { x: 455, y: 10.2, z: -1105 },
  // Kesselchen (high-speed uphill sweepers)
  { x: 545, y: 13.8, z: -1045 },
  { x: 645, y: 16.6, z: -985 },
  // Mutkurve & Klostertal
  { x: 750, y: 18.8, z: -945 },
  { x: 855, y: 19.6, z: -965 },
  // Caracciola-Karussell (iconic banked bowl sweep)
  { x: 960, y: 19.8, z: -1010 },
  { x: 1060, y: 21.2, z: -985 },
  { x: 1110, y: 22.8, z: -905 },
  // Hohe Acht (highest point on the entire Nürburgring!)
  { x: 1125, y: 26.0, z: -805 },
  { x: 1095, y: 24.4, z: -705 },
  // Hedwigshöhe -> Wippermann -> Eschbach
  { x: 1055, y: 21.8, z: -600 },
  { x: 1020, y: 19.0, z: -490 },
  // Brünnchen & Eiskurve
  { x: 980, y: 16.8, z: -380 },
  { x: 910, y: 15.6, z: -290 },
  // Pflanzgarten I & II
  { x: 825, y: 14.8, z: -215 },
  { x: 745, y: 13.6, z: -140 },
  // Schwalbenschwanz (Kleines Karussell)
  { x: 675, y: 13.0, z: -55 },
  { x: 590, y: 13.2, z: 25 },
  // Galgenkopf (sweeping launch onto Döttinger Höhe!)
  { x: 505, y: 13.6, z: 100 },
  // Döttinger Höhe (legendary full-throttle forest straight)
  { x: 375, y: 14.0, z: 145 },
  { x: 225, y: 13.8, z: 165 },
  // Antoniusbuche & Tiergarten fast sweeper
  { x: 80, y: 13.4, z: 175 },
];

// Shared authentic Südschleife southern loop (clockwise south from the main straight)
const SUDSCHLEIFE_CORE: Array<{ x: number; y: number; z: number }> = [
  { x: -165, y: 12.0, z: 245 },
  { x: -255, y: 10.6, z: 325 },
  // Scharfer Kopf (sweeping downhill bend)
  { x: -335, y: 8.8, z: 425 },
  { x: -395, y: 6.8, z: 535 },
  // Rassrück & Müllenbach
  { x: -435, y: 5.0, z: 655 },
  { x: -420, y: 3.4, z: 775 },
  // Bocksberg (far south hairpin!)
  { x: -350, y: 2.6, z: 855 },
  { x: -245, y: 3.8, z: 860 },
  // Seifgen & Aschenschlag climbing east-north
  { x: -145, y: 6.2, z: 800 },
  { x: -75, y: 8.6, z: 705 },
  // Bränkekopf forest sweep back toward Start-und-Zielgerade
  { x: -15, y: 10.4, z: 590 },
  { x: 35, y: 11.4, z: 465 },
  { x: 75, y: 12.0, z: 345 },
];

export const NURBURGRING_CIRCUITS: CircuitDef[] = [
  // 1. Modern Nürburgring GP-Strecke (F1 Grand Prix Circuit)
  {
    id: 'nurburgring_gp',
    name: 'Nürburgring GP-Strecke',
    shortName: 'Nürburgring',
    country: 'Germany',
    countryCode: 'DEU',
    lengthLabel: '5.15 km',
    corners: 15,
    trackWidth: 14.5,
    runoffWidth: 3.8,
    defaultLaps: 3,
    sampleCount: 640,
    sectorSplits: [0.33, 0.67],
    drsZones: [
      { startT: 0.90, endT: 0.08 }, // Start-und-Zielgerade
      { startT: 0.56, endT: 0.72 }, // Back straight toward NGK-Schikane
    ],
    waypoints: [
      // Start-und-Zielgerade heading northeast
      { x: 0, y: 8.0, z: 0 },
      { x: 105, y: 8.2, z: 0 },
      { x: 215, y: 8.4, z: 0 },
      // T1 Castrol-S (sharp downhill right hairpin)
      { x: 290, y: 7.4, z: 32 },
      { x: 296, y: 6.2, z: 95 },
      { x: 242, y: 5.4, z: 122 },
      // Mercedes Arena loop (distinct inner pocket south of main straight)
      { x: 165, y: 5.0, z: 106 },
      { x: 112, y: 4.8, z: 132 },
      { x: 102, y: 4.6, z: 185 },
      { x: 152, y: 4.8, z: 214 },
      { x: 215, y: 5.2, z: 218 },
      // T5 Ford-Kurve (sweeping south out of the Arena — strictly clear!)
      { x: 248, y: 4.2, z: 272 },
      { x: 185, y: 3.0, z: 322 },
      // Fast descent toward Dunlop-Kehre (far south)
      { x: 85, y: 1.8, z: 332 },
      { x: -20, y: 0.8, z: 320 },
      { x: -120, y: 0.2, z: 332 },
      // T7 Dunlop-Kehre (far-southwest hairpin)
      { x: -205, y: 0.0, z: 325 },
      { x: -255, y: 0.4, z: 268 },
      { x: -242, y: 1.6, z: 196 },
      // Michael-Schumacher-S climbing north (authentic Eifel elevation)
      { x: -222, y: 4.2, z: 115 },
      { x: -208, y: 7.8, z: 26 },
      { x: -195, y: 11.0, z: -65 },
      // Bit-Kurve / ADVAN-Bogen sweeping east along northern ridge
      { x: -158, y: 11.8, z: -155 },
      { x: -75, y: 11.4, z: -195 },
      // Fast back straight toward NGK-Schikane (strictly north of main straight!)
      { x: 35, y: 10.6, z: -190 },
      { x: 145, y: 9.6, z: -182 },
      // T13-T14 NGK-Schikane (wide clean sweeping chicane)
      { x: 225, y: 8.8, z: -152 },
      { x: 238, y: 8.2, z: -98 },
      { x: 182, y: 7.8, z: -68 },
      // T15 Coca-Cola-Kurve sweeping back onto Start-und-Zielgerade (clean inner return)
      { x: 75, y: 7.6, z: -68 },
      { x: -35, y: 7.6, z: -68 },
      { x: -95, y: 7.8, z: -42 },
      { x: -80, y: 8.0, z: -4 },
    ],
    biome: EIFEL_BIOME,
  },

  // 2. Nürburgring GP Sprint (Short DTM / F3 Layout)
  {
    id: 'nurburgring_sprint',
    name: 'Nürburgring GP Sprint',
    shortName: 'Nürb Sprint',
    country: 'Germany',
    countryCode: 'DEU',
    lengthLabel: '3.63 km',
    corners: 11,
    trackWidth: 14.5,
    runoffWidth: 3.8,
    defaultLaps: 5,
    sampleCount: 520,
    sectorSplits: [0.34, 0.67],
    drsZones: [
      { startT: 0.88, endT: 0.08 },
    ],
    waypoints: [
      // Start-und-Zielgerade heading east
      { x: 0, y: 8.0, z: 0 },
      { x: 105, y: 8.2, z: 0 },
      { x: 215, y: 8.4, z: 0 },
      // Castrol-S
      { x: 290, y: 7.4, z: 32 },
      { x: 296, y: 6.2, z: 95 },
      { x: 242, y: 5.4, z: 122 },
      // Mercedes Arena loop
      { x: 165, y: 5.0, z: 106 },
      { x: 112, y: 4.8, z: 132 },
      { x: 100, y: 4.6, z: 192 },
      { x: 35, y: 5.2, z: 222 },
      // Short Arena exit sweeping cleanly up the western climbing straight!
      { x: -68, y: 6.2, z: 212 },
      { x: -158, y: 7.2, z: 150 },
      { x: -195, y: 8.4, z: 45 },
      { x: -195, y: 9.8, z: -65 },
      { x: -158, y: 11.2, z: -155 },
      { x: -75, y: 11.2, z: -195 },
      // Back straight -> NGK-Schikane
      { x: 35, y: 10.6, z: -190 },
      { x: 145, y: 9.6, z: -182 },
      { x: 225, y: 8.8, z: -152 },
      { x: 238, y: 8.2, z: -98 },
      { x: 182, y: 7.8, z: -68 },
      // Coca-Cola-Kurve -> Finish
      { x: 75, y: 7.6, z: -68 },
      { x: -35, y: 7.6, z: -68 },
      { x: -95, y: 7.8, z: -42 },
      { x: -80, y: 8.0, z: -4 },
    ],
    biome: EIFEL_BIOME,
  },

  // 3. Nürburgring Nordschleife ("The Green Hell")
  {
    id: 'nurburgring_nordschleife',
    name: 'Nürburgring Nordschleife',
    shortName: 'Nordschleife',
    country: 'Germany',
    countryCode: 'DEU',
    lengthLabel: '20.83 km',
    corners: 73,
    trackWidth: 13.0,
    runoffWidth: 3.4,
    defaultLaps: 1,
    sampleCount: 920,
    sectorSplits: [0.32, 0.68],
    drsZones: [
      { startT: 0.87, endT: 0.96 }, // Döttinger Höhe massive straight!
    ],
    waypoints: [
      // T13 Start/Finish straight heading west toward Hatzenbach
      { x: 0, y: 13.0, z: 185 },
      { x: -85, y: 12.6, z: 205 },
      ...NORDSCHLEIFE_CORE,
    ],
    biome: EIFEL_LONG_BIOME,
  },

  // 4. Nürburgring 24h Combined Endurance (GP-Strecke + Nordschleife)
  {
    id: 'nurburgring_combined',
    name: 'Nürburgring 24h Combined',
    shortName: '24h Combined',
    country: 'Germany',
    countryCode: 'DEU',
    lengthLabel: '25.38 km',
    corners: 89,
    trackWidth: 13.5,
    runoffWidth: 3.6,
    defaultLaps: 1,
    sampleCount: 1000,
    sectorSplits: [0.22, 0.62],
    drsZones: [
      { startT: 0.91, endT: 0.04 }, // Start-und-Zielgerade
      { startT: 0.80, endT: 0.88 }, // Döttinger Höhe
    ],
    waypoints: [
      // GP Start-und-Zielgerade -> Castrol-S -> Mercedes Arena -> Ford -> Dunlop -> Schumacher-S
      { x: 10, y: 12.4, z: 215 },
      { x: 105, y: 11.4, z: 270 },
      { x: 175, y: 9.8, z: 335 },
      { x: 165, y: 8.6, z: 400 },
      { x: 95, y: 7.8, z: 418 },
      { x: 40, y: 7.2, z: 472 },
      { x: 65, y: 7.0, z: 538 },
      { x: 10, y: 6.4, z: 565 },
      { x: -55, y: 6.0, z: 510 },
      { x: -125, y: 5.8, z: 455 },
      // Dunlop-Kehre -> smooth Hatzenbach connector joining Nordschleife!
      { x: -195, y: 6.2, z: 485 },
      { x: -245, y: 7.4, z: 445 },
      { x: -215, y: 9.2, z: 365 },
      { x: -140, y: 11.2, z: 295 },
      { x: -118, y: 12.2, z: 235 },
      // Full Nordschleife loop
      ...NORDSCHLEIFE_CORE,
    ],
    biome: EIFEL_LONG_BIOME,
  },

  // 5. Historic Nürburgring Südschleife (Southern Loop 1927–1982)
  {
    id: 'nurburgring_sudschleife',
    name: 'Nürburgring Südschleife',
    shortName: 'Südschleife',
    country: 'Germany',
    countryCode: 'DEU',
    lengthLabel: '7.75 km',
    corners: 16,
    trackWidth: 13.5,
    runoffWidth: 3.4,
    defaultLaps: 3,
    sampleCount: 680,
    sectorSplits: [0.33, 0.67],
    drsZones: [
      { startT: 0.90, endT: 0.08 },
    ],
    waypoints: [
      // Start-und-Zielgerade heading northeast
      { x: 95, y: 12.4, z: 225 },
      { x: 135, y: 12.6, z: 120 },
      // Nordkehre (historic northern hairpin)
      { x: 142, y: 12.4, z: 20 },
      { x: 75, y: 12.2, z: -20 },
      { x: 10, y: 12.4, z: 35 },
      // Gegengrade south past the paddock back wall
      { x: -65, y: 12.4, z: 125 },
      ...SUDSCHLEIFE_CORE,
    ],
    biome: EIFEL_BIOME,
  },

  // 6. Historic Nürburgring Betonschleife / Zielschleife (Concrete Loop 1927–1982)
  {
    id: 'nurburgring_betonschleife',
    name: 'Nürburgring Betonschleife',
    shortName: 'Betonschleife',
    country: 'Germany',
    countryCode: 'DEU',
    lengthLabel: '2.28 km',
    corners: 4,
    trackWidth: 14.0,
    runoffWidth: 3.5,
    defaultLaps: 5,
    sampleCount: 360,
    sectorSplits: [0.33, 0.67],
    drsZones: [
      { startT: 0.85, endT: 0.14 },
      { startT: 0.36, endT: 0.64 },
    ],
    waypoints: [
      // Historic concrete Start-und-Zielgerade heading northeast
      { x: -120, y: 9.0, z: -18 },
      { x: 0, y: 9.2, z: -18 },
      { x: 125, y: 9.4, z: -18 },
      // Nordkehre (sweeping concrete right-hand hairpin)
      { x: 205, y: 9.2, z: 18 },
      { x: 215, y: 8.8, z: 72 },
      { x: 145, y: 8.6, z: 105 },
      // Parallel Gegengrade heading southwest
      { x: 10, y: 8.6, z: 105 },
      { x: -125, y: 8.6, z: 105 },
      // Südkehre (sweeping concrete return hairpin)
      { x: -205, y: 8.8, z: 72 },
      { x: -205, y: 9.0, z: 18 },
    ],
    biome: BETON_BIOME,
  },

  // 7. Historic Nürburgring Gesamtstrecke (Full 1927 Nordschleife + Südschleife)
  {
    id: 'nurburgring_gesamtstrecke',
    name: 'Nürburgring Gesamtstrecke',
    shortName: 'Gesamtstrecke',
    country: 'Germany',
    countryCode: 'DEU',
    lengthLabel: '28.27 km',
    corners: 89,
    trackWidth: 13.0,
    runoffWidth: 3.4,
    defaultLaps: 1,
    sampleCount: 1060,
    sectorSplits: [0.28, 0.72],
    drsZones: [
      { startT: 0.92, endT: 0.03 },
      { startT: 0.63, endT: 0.71 }, // Döttinger Höhe straight
    ],
    waypoints: [
      // Start-und-Zielgerade (heading west into Hatzenbach -> Full Nordschleife north loop)
      { x: 60, y: 12.6, z: 265 },
      { x: -35, y: 12.8, z: 260 },
      { x: -115, y: 12.6, z: 245 },
      ...NORDSCHLEIFE_CORE.slice(0, -1),
      // Tiergarten sweeps cleanly south-east (strictly east/south of Start straight!) into Südschleife!
      { x: 185, y: 13.2, z: 235 },
      { x: 210, y: 12.5, z: 345 },
      { x: 215, y: 11.4, z: 455 },
      // Bränkekopf -> Aschenschlag -> Seifgen -> Bocksberg (far south hairpin!)
      { x: 165, y: 10.2, z: 585 },
      { x: 75, y: 8.6, z: 705 },
      { x: -55, y: 6.4, z: 805 },
      { x: -205, y: 4.0, z: 855 },
      { x: -345, y: 2.6, z: 835 },
      { x: -420, y: 3.8, z: 745 },
      // Müllenbach -> Rassrück -> Scharfer Kopf climbing back cleanly south of Start straight!
      { x: -405, y: 5.8, z: 625 },
      { x: -325, y: 8.0, z: 515 },
      { x: -195, y: 10.0, z: 435 },
      { x: -35, y: 11.4, z: 395 },
      { x: 95, y: 12.1, z: 360 },
      { x: 138, y: 12.4, z: 310 },
    ],
    biome: EIFEL_LONG_BIOME,
  },
];
