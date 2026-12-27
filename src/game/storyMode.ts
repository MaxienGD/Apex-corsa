import { CircuitId, TireCompound, WeatherMode } from './types';

export const STORY_ARC_TITLE = 'Apex & Ashes';
export const DEFAULT_PLAYER_USERNAME = 'Rook';
export const VALKYRIE_TEAM_ID = 'valkyrie';

export type StorySpeaker = 'MARCUS' | 'JULIAN' | 'VIKTOR';
export type StoryChoiceKey = 'A' | 'B';
export type StoryChapterId = 1 | 2 | 3;
export type StoryAtmosphere = 'day' | 'rain' | 'night';

export interface StoryRadioLine {
  id: string;
  speaker: StorySpeaker;
  role: string;
  trigger: 'LIGHTS_OUT' | 'LAP_MID' | 'FINAL_LAP' | 'EVENT_REACTION';
  text: string; // strictly < 16 words
}

export interface StoryChoiceOption {
  key: StoryChoiceKey;
  label: string;
  detail: string;
  loyaltyDelta: number;
  respectDelta: number;
  reactionSpeaker: StorySpeaker;
  reactionLine: string; // strictly < 16 words
}

export interface StoryEpisodePayload {
  episode_title: string;
  visual_scene_cue: string;
  pre_race_briefing: string;
  live_radio_lines: StoryRadioLine[];
  player_choice: {
    id: string;
    prompt: string;
    trigger: string;
    options: [StoryChoiceOption, StoryChoiceOption];
  };
}

export interface StoryChapterMeta {
  id: StoryChapterId;
  title: string;
  subtitle: string;
  accentHex: string;
}

export interface StoryEpisodeDef {
  episodeNumber: number;
  chapter: StoryChapterId;
  shortTitle: string;
  venue: string;
  countryCode: string;
  circuitId: CircuitId; // Maps episode cleanly onto one of our playable 3D circuits
  weather: WeatherMode;
  atmosphere: StoryAtmosphere;
  neonTheme?: 'jeddah' | 'singapore' | 'vegas' | 'desert' | 'abudhabi';
  laps: number;
  compound: TireCompound;
  targetPosition: number;
  playerGridSlot: number; // 0-indexed (0 = P1, 3 = P4, 7 = P8)
  visualSceneCue: string;
  briefingTemplate: string;
  radioTemplates: {
    lightsOut: { speaker: StorySpeaker; text: string };
    lapMid: { speaker: StorySpeaker; text: string };
    finalLap: { speaker: StorySpeaker; text: string };
    eventReaction: { speaker: StorySpeaker; text: string };
  };
  choice: {
    id: string;
    prompt: string;
    trigger: string;
    options: [
      Omit<StoryChoiceOption, 'key'>,
      Omit<StoryChoiceOption, 'key'>
    ];
  };
}

export interface EpisodeProgressRecord {
  completed: boolean;
  bestFinish: number | null;
  choiceKey: StoryChoiceKey | null;
  targetMet: boolean;
  completedAt: string | null;
}

export interface StoryState {
  playerUsername: string;
  loyalty: number; // Team_Loyalty 0..100
  respect: number; // Rival_Respect 0..100
  selectedEpisode: number; // 1..15
  episodes: Record<number, EpisodeProgressRecord>;
}

export const STORY_CHAPTERS: readonly StoryChapterMeta[] = [
  {
    id: 1,
    title: 'Chapter 1: The Slipstream',
    subtitle: 'Proving Your Seat',
    accentHex: '#00e5ff',
  },
  {
    id: 2,
    title: 'Chapter 2: The Upgrade Split',
    subtitle: 'Garage Civil War',
    accentHex: '#f59e0b',
  },
  {
    id: 3,
    title: 'Chapter 3: The Final Lap',
    subtitle: 'World Championship Decider',
    accentHex: '#ef4444',
  },
];

export const STORY_EPISODES: readonly StoryEpisodeDef[] = [
  // ================= CHAPTER 1: THE SLIPSTREAM =================
  {
    episodeNumber: 1,
    chapter: 1,
    shortTitle: 'Rain in Melbourne',
    venue: 'Melbourne',
    countryCode: 'AUS',
    circuitId: 'monza',
    weather: 'wet',
    atmosphere: 'rain',
    laps: 3,
    compound: 'soft',
    targetPosition: 4,
    playerGridSlot: 3,
    visualSceneCue:
      '[VISUAL_SCENE] Low tracking shot across wet tarmac, slate storm clouds, cyan Valkyrie rain spray plumes, visor droplets catching amber pit lights.',
    briefingTemplate:
      'Debut in the rain, {{PLAYER}}. Vance Global eyes are glued to our telemetry wall. Julian spun in warm-up and is recovering from the back—keep the Valkyrie clean, hit P4 or better, and manage the spray.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Wet grip low, {{PLAYER}}. Brake early, keep Julian clear behind.',
      },
      lapMid: {
        speaker: 'MARCUS',
        text: 'Julian spun wide. Hold P4 and back up those rivals.',
      },
      finalLap: {
        speaker: 'JULIAN',
        text: 'Nice pace, {{PLAYER}}. Just remember whose family funds this seat.',
      },
      eventReaction: {
        speaker: 'VIKTOR',
        text: 'Fresh rookie in cyan. Let us see how you swim.',
      },
    },
    choice: {
      id: 'ep1_team_order',
      prompt: 'Julian is recovering fast behind you. Marcus orders you to hold P4 and block.',
      trigger: 'LAP_2_SECTOR_2',
      options: [
        {
          label: 'Obey Team Orders',
          detail: 'Hold formation and defend the pack for Julian.',
          loyaltyDelta: 12,
          respectDelta: -6,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Copy, {{PLAYER}}. Clean defense—pit wall appreciates the discipline.',
        },
        {
          label: 'Break Away Flat-Out',
          detail: 'Chase the podium and let Julian fight alone.',
          loyaltyDelta: -10,
          respectDelta: 12,
          reactionSpeaker: 'JULIAN',
          reactionLine: 'So that is how you play, {{PLAYER}}? Noted.',
        },
      ],
    },
  },
  {
    episodeNumber: 2,
    chapter: 1,
    shortTitle: 'Night Lights in Jeddah',
    venue: 'Jeddah',
    countryCode: 'KSA',
    circuitId: 'monaco',
    weather: 'overcast',
    atmosphere: 'night',
    neonTheme: 'jeddah',
    laps: 3,
    compound: 'soft',
    targetPosition: 3,
    playerGridSlot: 4,
    visualSceneCue:
      '[VISUAL_SCENE] High-speed floodlit street canyon, razor-close barrier sparks, electric cyan carbon reflections sweeping under sodium light gantries.',
    briefingTemplate:
      'Walls leave zero forgiveness tonight, {{PLAYER}}. Julian aborted his flyer rather than give you a qualifying tow. You start out of position—thread the barriers, chase P3, and answer on the stopwatch.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'No tow from Julian tonight, {{PLAYER}}. Earn every tenth solo.',
      },
      lapMid: {
        speaker: 'JULIAN',
        text: 'Stay off my gearbox. I am not pulling you forward.',
      },
      finalLap: {
        speaker: 'MARCUS',
        text: 'Battery green, DRS open. One clean lap seals P3.',
      },
      eventReaction: {
        speaker: 'VIKTOR',
        text: 'Valkyrie civil war already? Makes my title defense easy.',
      },
    },
    choice: {
      id: 'ep2_no_tow',
      prompt: 'Julian slams the door shut on the straight. How do you answer?',
      trigger: 'LAP_2_HAIRPIN',
      options: [
        {
          label: 'Stay Patient & Clean',
          detail: 'Shadow Julian safely without escalating paddock tension.',
          loyaltyDelta: 8,
          respectDelta: 4,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Smart heads win contracts, {{PLAYER}}. Keep it off the wall.',
        },
        {
          label: 'Late-Brake Inside',
          detail: 'Send it deep into the wall zone to rattle him.',
          loyaltyDelta: -8,
          respectDelta: 14,
          reactionSpeaker: 'VIKTOR',
          reactionLine: 'Bold move on Julian. Maybe this kid can drive.',
        },
      ],
    },
  },
  {
    episodeNumber: 3,
    chapter: 1,
    shortTitle: 'The Monaco Gamble',
    venue: 'Monaco',
    countryCode: 'MON',
    circuitId: 'monaco',
    weather: 'dry',
    atmosphere: 'day',
    laps: 3,
    compound: 'medium',
    targetPosition: 3,
    playerGridSlot: 2,
    visualSceneCue:
      '[VISUAL_SCENE] Golden harbor sunlight glinting off yacht glass, tight Armco camera swoop, heat shimmer over fresh red softs and scuffed mediums.',
    briefingTemplate:
      'Strategy screwed you early, {{PLAYER}}. Julian got the undercut with fresh softs while we left you out on worn rubber. Nurse the rears through the harbor chicane and stay on the podium.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Guard the left-front, {{PLAYER}}. Track position beats raw pace here.',
      },
      lapMid: {
        speaker: 'MARCUS',
        text: 'Julian boxed for softs. Stretch this stint two more corners.',
      },
      finalLap: {
        speaker: 'JULIAN',
        text: 'Move aside, {{PLAYER}}. Fresh tires are coming through fast.',
      },
      eventReaction: {
        speaker: 'MARCUS',
        text: 'Tire temps spiking. Brake balance forward two clicks.',
      },
    },
    choice: {
      id: 'ep3_worn_tires',
      prompt: 'Julian dives behind on fresh softs while your mediums fade.',
      trigger: 'LAP_2_TUNNEL',
      options: [
        {
          label: 'Yield Cleanly',
          detail: 'Wave Julian past to save your tires and appease pit wall.',
          loyaltyDelta: 11,
          respectDelta: -8,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Understood, {{PLAYER}}. Bring both Valkyries home on points.',
        },
        {
          label: 'Park on the Apex',
          detail: 'Make the car wide and defend every millimeter.',
          loyaltyDelta: -9,
          respectDelta: 13,
          reactionSpeaker: 'JULIAN',
          reactionLine: 'Marcus! Tell {{PLAYER}} to look in the mirrors!',
        },
      ],
    },
  },
  {
    episodeNumber: 4,
    chapter: 1,
    shortTitle: 'Silverstone Crosswinds',
    venue: 'Silverstone',
    countryCode: 'GBR',
    circuitId: 'silverstone',
    weather: 'overcast',
    atmosphere: 'day',
    laps: 3,
    compound: 'soft',
    targetPosition: 2,
    playerGridSlot: 3,
    visualSceneCue:
      '[VISUAL_SCENE] Sweeping drone pan over windswept British tarmac, brooding silver cloud deck, twin cyan chassis throwing sparks side-by-side at 300 km/h.',
    briefingTemplate:
      'High-speed crosswinds and thin patience, {{PLAYER}}. The board issued a direct warning before lights out: any contact with Julian terminates your seat tonight. Go wheel-to-wheel—just keep carbon intact.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Zero contact with Julian, {{PLAYER}}. Board is watching every inch.',
      },
      lapMid: {
        speaker: 'JULIAN',
        text: 'Back out of Copse, Rook! I will not yield!',
      },
      finalLap: {
        speaker: 'VIKTOR',
        text: 'Both Valkyries dancing on razor wire. Beautiful chaos.',
      },
      eventReaction: {
        speaker: 'MARCUS',
        text: 'Wind gusting at Maggotts. Hold that wheel steady.',
      },
    },
    choice: {
      id: 'ep4_silverstone_duel',
      prompt: 'Side-by-side with Julian at 300 km/h. Pit wall threatens termination on contact.',
      trigger: 'LAP_2_COPSE',
      options: [
        {
          label: 'Lift & Switchback',
          detail: 'Give racing room, protect your seat, line up the exit.',
          loyaltyDelta: 10,
          respectDelta: 6,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Brilliantly judged, {{PLAYER}}. That kept your contract alive.',
        },
        {
          label: 'Keep Foot Planted',
          detail: 'Refuse to blink and force Julian to lift first.',
          loyaltyDelta: -12,
          respectDelta: 15,
          reactionSpeaker: 'JULIAN',
          reactionLine: 'Are you insane, {{PLAYER}}?! You nearly took us out!',
        },
      ],
    },
  },
  {
    episodeNumber: 5,
    chapter: 1,
    shortTitle: 'Monza Temple of Speed',
    venue: 'Monza',
    countryCode: 'ITA',
    circuitId: 'monza',
    weather: 'dry',
    atmosphere: 'day',
    laps: 3,
    compound: 'soft',
    targetPosition: 1,
    playerGridSlot: 2,
    visualSceneCue:
      '[VISUAL_SCENE] Sun-drenched Italian trees, blistering straight-line heat haze, red rear-wing rain lights blinking through shimmering exhaust ripples and tow vortices.',
    briefingTemplate:
      'Chapter Finale, {{PLAYER}}. Your power unit is running hot, and Vance Global only wants one full-season signature. Beat Julian in the straight-line slipstream shootout and lock your seat for the entire year.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Engine temps amber, {{PLAYER}}. Use slipstream, not raw revs.',
      },
      lapMid: {
        speaker: 'MARCUS',
        text: 'Draft Julian down the main straight. Pull out late.',
      },
      finalLap: {
        speaker: 'VIKTOR',
        text: 'First real test, Rook. Show Monza you belong.',
      },
      eventReaction: {
        speaker: 'JULIAN',
        text: 'Full-season seat is mine, {{PLAYER}}. Eat my dirty air.',
      },
    },
    choice: {
      id: 'ep5_engine_heat',
      prompt: 'Oil temps peak while tucked inside Julian’s slipstream for the win.',
      trigger: 'FINAL_STRAIGHT',
      options: [
        {
          label: 'Manage Temps & Slipstream',
          detail: 'Save the engine and wait for the final DRS pull.',
          loyaltyDelta: 9,
          respectDelta: 7,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Ice in your veins, {{PLAYER}}. Full-season seat earned!',
        },
        {
          label: 'Max Party Mode',
          detail: 'Override engine limits and blast past at 340 km/h.',
          loyaltyDelta: -8,
          respectDelta: 14,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Temps redlining! You madman—bring it home now!',
        },
      ],
    },
  },

  // ================= CHAPTER 2: THE UPGRADE SPLIT =================
  {
    episodeNumber: 6,
    chapter: 2,
    shortTitle: 'Spa-Francorchamps Fog',
    venue: 'Spa-Francorchamps',
    countryCode: 'BEL',
    circuitId: 'spa',
    weather: 'wet',
    atmosphere: 'rain',
    laps: 3,
    compound: 'medium',
    targetPosition: 4,
    playerGridSlot: 5,
    visualSceneCue:
      '[VISUAL_SCENE] Dense Ardennes pine mist, cold cobalt sky, towering water rooster tails exploding out of Eau Rouge around a matte black Valkyrie.',
    briefingTemplate:
      'Hard truth, {{PLAYER}}. Only one new aero floor cleared freight before Spa—and the board bolted it onto Julian’s car. You are driving the slower baseline spec in heavy fog. Out-drive the machinery.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Old floor today, {{PLAYER}}. Make up speed in braking.',
      },
      lapMid: {
        speaker: 'MARCUS',
        text: 'Three tenths down on straights. Nail Eau Rouge flat.',
      },
      finalLap: {
        speaker: 'JULIAN',
        text: 'This new floor flies. Thanks for keeping it warm.',
      },
      eventReaction: {
        speaker: 'VIKTOR',
        text: 'Out-pacing the upgraded car? Your pit wall looks foolish.',
      },
    },
    choice: {
      id: 'ep6_upgrade_split',
      prompt: 'Engineers ask whether to leak Julian’s floor balance setup into your debrief.',
      trigger: 'LAP_1_KEMMEL',
      options: [
        {
          label: 'Respect Factory Protocol',
          detail: 'Run your own baseline setup and earn every tenth purely.',
          loyaltyDelta: 11,
          respectDelta: 6,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Pure grit, {{PLAYER}}. The factory crew hears you loud.',
        },
        {
          label: 'Call Out the Board',
          detail: 'Blast the upgrade split on open team radio.',
          loyaltyDelta: -14,
          respectDelta: 12,
          reactionSpeaker: 'VIKTOR',
          reactionLine: 'Finally some honesty on Valkyrie radio. Respect, kid.',
        },
      ],
    },
  },
  {
    episodeNumber: 7,
    chapter: 2,
    shortTitle: 'Zandvoort Banking',
    venue: 'Zandvoort',
    countryCode: 'NED',
    circuitId: 'silverstone',
    weather: 'dry',
    atmosphere: 'day',
    laps: 3,
    compound: 'soft',
    targetPosition: 2,
    playerGridSlot: 2,
    visualSceneCue:
      '[VISUAL_SCENE] Crisp coastal dune light, steep banked corners tilted low on camera, orange grandstand flares drifting across cyan carbon bodywork.',
    briefingTemplate:
      'You out-qualified Julian in the old car, {{PLAYER}}, and now the garage is on fire. Vance Sr. is furious—Julian accused your mechanics of hiding telemetry. Ignore the noise and prove it on track.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Garage tensions high, {{PLAYER}}. Block out the noise and push.',
      },
      lapMid: {
        speaker: 'JULIAN',
        text: 'My engineers want your steering trace. Hand it over.',
      },
      finalLap: {
        speaker: 'MARCUS',
        text: 'Your crew stayed all night. Repay them with P2.',
      },
      eventReaction: {
        speaker: 'VIKTOR',
        text: 'Faster in the old chassis? Impressive work, Rook.',
      },
    },
    choice: {
      id: 'ep7_telemetry_feud',
      prompt: 'Julian demands full access to your garage’s secret damper telemetry.',
      trigger: 'LAP_2_BANKING',
      options: [
        {
          label: 'Share Telemetry Data',
          detail: 'Prove you have nothing to hide and calm Vance Global.',
          loyaltyDelta: 13,
          respectDelta: -7,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Bigger person, {{PLAYER}}. Tension cooled—for now.',
        },
        {
          label: 'Lock Your Data Box',
          detail: 'Back your mechanics and keep every winning secret.',
          loyaltyDelta: -11,
          respectDelta: 13,
          reactionSpeaker: 'JULIAN',
          reactionLine: 'Then you are on your own inside this garage.',
        },
      ],
    },
  },
  {
    episodeNumber: 8,
    chapter: 2,
    shortTitle: 'Singapore Heatwave',
    venue: 'Singapore',
    countryCode: 'SGP',
    circuitId: 'monaco',
    weather: 'overcast',
    atmosphere: 'night',
    neonTheme: 'singapore',
    laps: 3,
    compound: 'hard',
    targetPosition: 2,
    playerGridSlot: 1,
    visualSceneCue:
      '[VISUAL_SCENE] Humid tropical night reflections, dense neon skyline, glowing cherry-red brake discs pulsing beneath electric cyan floor sparks.',
    briefingTemplate:
      'Brutal cockpit heat tonight, {{PLAYER}}. Julian suffered a brake-by-wire failure on the out-lap and retired early. That leaves only you against Viktor Kroll’s Apex Racing machine—defend P2 alone.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Julian is out, {{PLAYER}}. You carry Valkyrie GP tonight.',
      },
      lapMid: {
        speaker: 'VIKTOR',
        text: 'No teammate left, {{PLAYER}}. Just you and me now.',
      },
      finalLap: {
        speaker: 'MARCUS',
        text: 'Brakes glowing hot. Keep Viktor behind two more sectors.',
      },
      eventReaction: {
        speaker: 'MARCUS',
        text: 'Hydration warning. Eyes sharp on exit curbs.',
      },
    },
    choice: {
      id: 'ep8_viktor_defense',
      prompt: 'Viktor Kroll fills your mirrors with DRS surging on the final sector.',
      trigger: 'LAP_3_HARBOR',
      options: [
        {
          label: 'Drain ERS to Defend',
          detail: 'Burn the full battery to protect P2 for Valkyrie GP.',
          loyaltyDelta: 10,
          respectDelta: 8,
          reactionSpeaker: 'VIKTOR',
          reactionLine: 'Solid wall tonight, Rook. See you at the top.',
        },
        {
          label: 'Charge & Attack P1',
          detail: 'Ignore P2 safety and lunge recklessly for the lead.',
          loyaltyDelta: -8,
          respectDelta: 15,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Heart rate peaking! Send it if you have grip!',
        },
      ],
    },
  },
  {
    episodeNumber: 9,
    chapter: 2,
    shortTitle: 'Suzuka S-Curves',
    venue: 'Suzuka',
    countryCode: 'JPN',
    circuitId: 'spa',
    weather: 'wet',
    atmosphere: 'rain',
    laps: 3,
    compound: 'medium',
    targetPosition: 3,
    playerGridSlot: 3,
    visualSceneCue:
      '[VISUAL_SCENE] Torrential typhoon mist rolling over sweeping S-curves, dramatic wiper-less visor glare, luminous cyan rain spray slicing darkened grandstands.',
    briefingTemplate:
      'Typhoon radar just turned violet, {{PLAYER}}. Standing water is pooling fast across the S-curves. Pit wall is split down the middle—box for safe full-wet pace or stay out on Intermediates for a bold podium.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Typhoon hitting Sector 1, {{PLAYER}}. Stay off painted curbs.',
      },
      lapMid: {
        speaker: 'MARCUS',
        text: 'Track turning into rivers. Box call is your decision.',
      },
      finalLap: {
        speaker: 'VIKTOR',
        text: 'Staying out in this flood? Either genius or crazy.',
      },
      eventReaction: {
        speaker: 'JULIAN',
        text: 'Do not bin the chassis in my weather.',
      },
    },
    choice: {
      id: 'ep9_typhoon_call',
      prompt: 'Heavy rain intensifies mid-lap. Safe pit stop or stay out on slicking tread?',
      trigger: 'LAP_1_S_CURVES',
      options: [
        {
          label: 'Pit for Full Wets',
          detail: 'Follow Marcus’s cautious rain strategy and finish safe.',
          loyaltyDelta: 12,
          respectDelta: -4,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Safe call, {{PLAYER}}. Maximum grip for the final sprint.',
        },
        {
          label: 'Stay on Intermediates',
          detail: 'Risk aquaplaning for a daring podium undercut.',
          loyaltyDelta: -9,
          respectDelta: 14,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Bold roll of the dice. Feather throttle through puddles!',
        },
      ],
    },
  },
  {
    episodeNumber: 10,
    chapter: 2,
    shortTitle: 'Interlagos Storm',
    venue: 'Interlagos',
    countryCode: 'BRA',
    circuitId: 'monza',
    weather: 'wet',
    atmosphere: 'rain',
    laps: 3,
    compound: 'soft',
    targetPosition: 5,
    playerGridSlot: 7,
    visualSceneCue:
      '[VISUAL_SCENE] Electric violet storm clouds over São Paulo, lightning rim-lighting wet kerbs, carbon debris flying as twin Valkyrie cars brush at Turn 1.',
    briefingTemplate:
      'Chapter Finale, {{PLAYER}}. Equal upgrades finally arrived—and lasted one corner before you and Julian clashed at Turn 1. You restart at the tail of the pack. Slice through to P5 or our season budget collapses.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Front wing patched, {{PLAYER}}. P5 saves next year’s budget.',
      },
      lapMid: {
        speaker: 'JULIAN',
        text: 'You turned in on me! Own it, Rook!',
      },
      finalLap: {
        speaker: 'MARCUS',
        text: 'Two cars left ahead. Dive late on the brakes.',
      },
      eventReaction: {
        speaker: 'VIKTOR',
        text: 'Valkyrie tearing itself apart. Thanks for the free trophy.',
      },
    },
    choice: {
      id: 'ep10_turn1_blame',
      prompt: 'Stewards ask for your Turn 1 collision statement over radio.',
      trigger: 'LAP_2_SENNA_S',
      options: [
        {
          label: 'Take Shared Blame',
          detail: 'Protect Valkyrie GP sponsorship and keep focus on recovery.',
          loyaltyDelta: 14,
          respectDelta: 2,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Sponsor calm restored. Now carve through to P5.',
        },
        {
          label: 'Blame Julian Openly',
          detail: 'Demand stewards review his aggressive Turn 1 lunge.',
          loyaltyDelta: -15,
          respectDelta: 11,
          reactionSpeaker: 'JULIAN',
          reactionLine: 'War declared, {{PLAYER}}. See you in Texas.',
        },
      ],
    },
  },

  // ================= CHAPTER 3: THE FINAL LAP =================
  {
    episodeNumber: 11,
    chapter: 3,
    shortTitle: 'Austin COTA Showdown',
    venue: 'Austin COTA',
    countryCode: 'USA',
    circuitId: 'silverstone',
    weather: 'dry',
    atmosphere: 'day',
    laps: 3,
    compound: 'soft',
    targetPosition: 1,
    playerGridSlot: 2,
    visualSceneCue:
      '[VISUAL_SCENE] Golden Texas sunset backlighting cresting hill corners, triple-wide dust plumes, cyan and crimson cars locked three-abreast in title combat.',
    briefingTemplate:
      'Welcome to the title fight, {{PLAYER}}. Three drivers—you, Julian Vance, and reigning champion Viktor Kroll—are mathematically alive for the World Championship. Assert dominance in Texas.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Three-way title war starts now, {{PLAYER}}. Beat both rivals.',
      },
      lapMid: {
        speaker: 'VIKTOR',
        text: 'Champions do not fold in Texas. Show me something.',
      },
      finalLap: {
        speaker: 'JULIAN',
        text: 'Hands off P1, {{PLAYER}}. Vance Global owns this crown.',
      },
      eventReaction: {
        speaker: 'MARCUS',
        text: 'Tire wear balanced. Push for fastest lap.',
      },
    },
    choice: {
      id: 'ep11_three_way',
      prompt: 'Viktor and Julian fight side-by-side ahead. Pick your attack line.',
      trigger: 'LAP_2_ESSE_COMPLEX',
      options: [
        {
          label: 'Slipstream Past Viktor',
          detail: 'Target the reigning champion first and earn his respect.',
          loyaltyDelta: 4,
          respectDelta: 13,
          reactionSpeaker: 'VIKTOR',
          reactionLine: 'Ha! Good launch, Rook. Game on.',
        },
        {
          label: 'Cut Inside Julian',
          detail: 'Send a ruthless statement directly to your teammate.',
          loyaltyDelta: -12,
          respectDelta: 10,
          reactionSpeaker: 'JULIAN',
          reactionLine: 'Marcus, rein him in before we crash again!',
        },
      ],
    },
  },
  {
    episodeNumber: 12,
    chapter: 3,
    shortTitle: 'Mexico City Thin Air',
    venue: 'Mexico City',
    countryCode: 'MEX',
    circuitId: 'monza',
    weather: 'overcast',
    atmosphere: 'day',
    laps: 3,
    compound: 'medium',
    targetPosition: 2,
    playerGridSlot: 3,
    visualSceneCue:
      '[VISUAL_SCENE] High-altitude hazy sunlight, shimmer rising off stadium asphalt, turbo intake exhaust flare and drifting paper confetti against dark Valkyrie carbon.',
    briefingTemplate:
      'Thin air is choking our turbo cooling, {{PLAYER}}. Marcus is under immense pressure from Vance Sr. to turn down your engine mode and lift Julian up the title table. Decide who you race for.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Thin air hurting cooling, {{PLAYER}}. Lift and coast early.',
      },
      lapMid: {
        speaker: 'MARCUS',
        text: 'Management orders: drop to mode four for Julian.',
      },
      finalLap: {
        speaker: 'JULIAN',
        text: 'Do your job, {{PLAYER}}. Let me pass clean.',
      },
      eventReaction: {
        speaker: 'VIKTOR',
        text: 'Do not bend the knee, Rook. Race me.',
      },
    },
    choice: {
      id: 'ep12_engine_sacrifice',
      prompt: 'Marcus begs you to turn down engine power to hand Julian victory.',
      trigger: 'LAP_2_STADIUM',
      options: [
        {
          label: 'Drop to Mode 4',
          detail: 'Obey pit wall and sacrifice your shot for Julian.',
          loyaltyDelta: 16,
          respectDelta: -12,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Tough ask, {{PLAYER}}. Team owes you massively.',
        },
        {
          label: 'Hold Full Power',
          detail: 'Reject the order and chase the championship yourself.',
          loyaltyDelta: -16,
          respectDelta: 14,
          reactionSpeaker: 'VIKTOR',
          reactionLine: 'Good. Real champions never trade wins away.',
        },
      ],
    },
  },
  {
    episodeNumber: 13,
    chapter: 3,
    shortTitle: 'Las Vegas Strip',
    venue: 'Las Vegas',
    countryCode: 'USA',
    circuitId: 'monaco',
    weather: 'overcast',
    atmosphere: 'night',
    neonTheme: 'vegas',
    laps: 3,
    compound: 'soft',
    targetPosition: 1,
    playerGridSlot: 3,
    visualSceneCue:
      '[VISUAL_SCENE] Midnight neon boulevard reflecting magenta and cyan off glossy carbon bodywork, cold tire smoke clouds under dazzling Vegas casino LED strips.',
    briefingTemplate:
      'Vance Global stopped playing nice, {{PLAYER}}. Before qualifying they threatened to pull every dollar unless you sign as Julian’s #2 driver for next season. Race angry—and take the Strip.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Cold midnight rubber, {{PLAYER}}. Warm fronts aggressively.',
      },
      lapMid: {
        speaker: 'JULIAN',
        text: 'Sign the #2 paper tonight and keep your paycheck.',
      },
      finalLap: {
        speaker: 'VIKTOR',
        text: 'You deserve better than playing second fiddle, Rook.',
      },
      eventReaction: {
        speaker: 'MARCUS',
        text: 'Ignore the contract talk. Deliver on the Strip.',
      },
    },
    choice: {
      id: 'ep13_contract_ultimatum',
      prompt: 'Vance Global slides a #2 driver contract onto your cockpit console.',
      trigger: 'LAP_2_STRIP',
      options: [
        {
          label: 'Consider the Deal',
          detail: 'Secure Valkyrie GP funding and stay loyal through Abu Dhabi.',
          loyaltyDelta: 14,
          respectDelta: -10,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Noted, {{PLAYER}}. Keep the car straight to the flag.',
        },
        {
          label: 'Reject the Ultimatum',
          detail: 'Tear up #2 status and let your driving talk.',
          loyaltyDelta: -14,
          respectDelta: 16,
          reactionSpeaker: 'VIKTOR',
          reactionLine: 'Welcome to the big leagues, {{PLAYER}}. See you soon.',
        },
      ],
    },
  },
  {
    episodeNumber: 14,
    chapter: 3,
    shortTitle: 'Lusail Desert Night',
    venue: 'Lusail',
    countryCode: 'QAT',
    circuitId: 'silverstone',
    weather: 'dry',
    atmosphere: 'night',
    neonTheme: 'desert',
    laps: 3,
    compound: 'soft',
    targetPosition: 1,
    playerGridSlot: 1,
    visualSceneCue:
      '[VISUAL_SCENE] Amber desert floodlights cutting velvety night sky, blowing sand haze, scorching orange tire sparks arcing off high-speed Lusail apex kerbs.',
    briefingTemplate:
      'Pure speed test before the finale, {{PLAYER}}. Sand and brutal lateral loads are shredding every soft compound on the grid. Set a crushing pace under extreme degradation to tie Julian going into Abu Dhabi.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Pole lap energy, {{PLAYER}}. Protect the front-left through sector 2.',
      },
      lapMid: {
        speaker: 'MARCUS',
        text: 'Track record pace! Keep it off the rough sand.',
      },
      finalLap: {
        speaker: 'JULIAN',
        text: 'One more lap, {{PLAYER}}. Then Abu Dhabi decides everything.',
      },
      eventReaction: {
        speaker: 'VIKTOR',
        text: 'I am right here if your rubber quits.',
      },
    },
    choice: {
      id: 'ep14_quali_push',
      prompt: 'Tires are blistering on the final push lap. Push to the edge or play safe?',
      trigger: 'LAP_3_DESERT_SWEEP',
      options: [
        {
          label: 'Protect Tire Life',
          detail: 'Bank a consistent finish and preserve chassis health.',
          loyaltyDelta: 8,
          respectDelta: 4,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'Clean execution, {{PLAYER}}. Heading into Abu Dhabi tied!',
        },
        {
          label: 'Chase Track Record',
          detail: 'Risk blistering for pole authority over Julian and Viktor.',
          loyaltyDelta: -6,
          respectDelta: 15,
          reactionSpeaker: 'VIKTOR',
          reactionLine: 'Blistering pace, Rook. Abu Dhabi is going to burn.',
        },
      ],
    },
  },
  {
    episodeNumber: 15,
    chapter: 3,
    shortTitle: 'Abu Dhabi Finale',
    venue: 'Abu Dhabi',
    countryCode: 'UAE',
    circuitId: 'monza',
    weather: 'dry',
    atmosphere: 'night',
    neonTheme: 'abudhabi',
    laps: 3,
    compound: 'soft',
    targetPosition: 1,
    playerGridSlot: 2,
    visualSceneCue:
      '[VISUAL_SCENE] Twilight transitioning into electric cyan marina LED glow, fireworks bursting across desert sky, fierce titanium spark shower during final-lap three-car sprint.',
    briefingTemplate:
      'Season Climax, {{PLAYER}}. Equal on points with Julian Vance. One final race decides the Drivers’ World Championship and the Constructors’ Trophy. On the last lap, everything breaks loose—write your ending in Apex & Ashes.',
    radioTemplates: {
      lightsOut: {
        speaker: 'MARCUS',
        text: 'Everything comes down to this, {{PLAYER}}. Drive your heart out.',
      },
      lapMid: {
        speaker: 'JULIAN',
        text: 'Tires are gone! My rears are shredding—help me!',
      },
      finalLap: {
        speaker: 'VIKTOR',
        text: 'Your choice, Rook. Team trophy, or the world crown.',
      },
      eventReaction: {
        speaker: 'MARCUS',
        text: 'Checkered flag ahead. Whatever happens, legend status earned.',
      },
    },
    choice: {
      id: 'ep15_finale_choice',
      prompt: 'FINAL LAP: Julian’s tires fail as Viktor attacks. Trophy or World Crown?',
      trigger: 'FINAL_LAP_TWILIGHT',
      options: [
        {
          label: 'Defend Julian (Constructors)',
          detail: 'Block Viktor to lock Valkyrie GP’s Constructors’ Trophy.',
          loyaltyDelta: 25,
          respectDelta: -5,
          reactionSpeaker: 'MARCUS',
          reactionLine: 'World Constructors’ Champions! You saved Valkyrie GP, {{PLAYER}}!',
        },
        {
          label: 'Overtake Both (Drivers Crown)',
          detail: 'Leave Julian behind and claim the Drivers’ World Championship.',
          loyaltyDelta: -20,
          respectDelta: 25,
          reactionSpeaker: 'VIKTOR',
          reactionLine: 'New World Champion. You earned every inch, {{PLAYER}}.',
        },
      ],
    },
  },
];

export function clampStat(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function normalizePlayerUsername(raw?: string): string {
  const cleaned = (raw ?? '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : DEFAULT_PLAYER_USERNAME;
}

export function interpolateDriverName(template: string, username: string): string {
  const name = normalizePlayerUsername(username);
  return template
    .replaceAll('{{PLAYER_USERNAME}}', name)
    .replaceAll('{{PLAYER}}', name);
}

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

export function getEpisodeByNumber(episodeNumber: number): StoryEpisodeDef {
  return STORY_EPISODES.find((e) => e.episodeNumber === episodeNumber) ?? STORY_EPISODES[0];
}

export function getChapterMeta(chapterId: StoryChapterId): StoryChapterMeta {
  return STORY_CHAPTERS.find((c) => c.id === chapterId) ?? STORY_CHAPTERS[0];
}

export function getEpisodeWeatherLabel(ep: StoryEpisodeDef): 'RAIN' | 'NIGHT' | 'CLOUD' | 'DRY' {
  if (ep.atmosphere === 'rain' || ep.weather === 'wet') return 'RAIN';
  if (ep.atmosphere === 'night') return 'NIGHT';
  if (ep.weather === 'overcast') return 'CLOUD';
  return 'DRY';
}

export function getEpisodeTickerLabel(ep: StoryEpisodeDef): string {
  return `${ep.venue.toUpperCase()} · ${ep.laps} LAPS · ${getEpisodeWeatherLabel(ep)}`;
}

export function getJulianStartPosition(ep: StoryEpisodeDef): number {
  const aiSlots = Array.from({ length: 8 }, (_, i) => i).filter((i) => i !== ep.playerGridSlot);
  const julianSlot = aiSlots[Math.min(1, aiSlots.length - 1)] ?? 1;
  return julianSlot + 1;
}

export function buildFinalLapReaction(
  episodeNumber: number,
  choiceKey: StoryChoiceKey | null,
  username: string
): { speaker: StorySpeaker; role: string; text: string } {
  const ep = getEpisodeByNumber(episodeNumber);
  const name = normalizePlayerUsername(username);
  if (choiceKey === 'A') {
    const line = interpolateDriverName(
      `Final lap, ${name}. Team order locked—bring both Valkyries home.`,
      name
    );
    return { speaker: 'MARCUS', role: getSpeakerRole('MARCUS'), text: line };
  }
  if (choiceKey === 'B') {
    const line = interpolateDriverName(
      `Final lap, ${name}. You went rogue—now finish ahead of Julian.`,
      name
    );
    return { speaker: 'JULIAN', role: getSpeakerRole('JULIAN'), text: line };
  }
  const fallback = ep.radioTemplates.finalLap;
  return {
    speaker: fallback.speaker,
    role: getSpeakerRole(fallback.speaker),
    text: interpolateDriverName(fallback.text, name),
  };
}

export function buildCompactGridBriefing(episodeNumber: number, username: string): string {
  const ep = getEpisodeByNumber(episodeNumber);
  const name = normalizePlayerUsername(username);
  const text = interpolateDriverName(ep.briefingTemplate, name);
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (sentences.length <= 2) return text;
  return `${sentences[0]} ${sentences[1]}`;
}

export function createInitialStoryState(playerUsername = DEFAULT_PLAYER_USERNAME): StoryState {
  const episodes: Record<number, EpisodeProgressRecord> = {};
  for (const ep of STORY_EPISODES) {
    episodes[ep.episodeNumber] = {
      completed: false,
      bestFinish: null,
      choiceKey: null,
      targetMet: false,
      completedAt: null,
    };
  }
  return {
    playerUsername: normalizePlayerUsername(playerUsername),
    loyalty: 50,
    respect: 50,
    selectedEpisode: 1,
    episodes,
  };
}

export function getCompletedEpisodesCount(state: StoryState): number {
  return STORY_EPISODES.reduce(
    (sum, ep) => sum + (state.episodes[ep.episodeNumber]?.completed ? 1 : 0),
    0
  );
}

export function getSpeakerRole(speaker: StorySpeaker): string {
  if (speaker === 'MARCUS') return 'Race Engineer';
  if (speaker === 'JULIAN') return 'Valkyrie #18 · Teammate';
  return 'Apex Racing · Champion';
}

/**
 * Generates the exact structured JSON payload requested for any episode,
 * reacting live to player username, loyalty, respect, and race trigger event.
 */
export function buildEpisodePayload(
  episodeNumber: number,
  state: Pick<StoryState, 'playerUsername' | 'loyalty' | 'respect'>,
  raceEvent = 'PRE_RACE_GRID'
): StoryEpisodePayload {
  const ep = getEpisodeByNumber(episodeNumber);
  const name = normalizePlayerUsername(state.playerUsername);
  const loyalty = clampStat(state.loyalty);
  const respect = clampStat(state.respect);

  // Subtle dynamic mood tail in Marcus's briefing based on live Loyalty/Respect stats
  let briefingMood = '';
  if (loyalty >= 75) {
    briefingMood = ` The pit wall backs you fully right now, ${name}.`;
  } else if (loyalty <= 30) {
    briefingMood = ` Watch your back—the board is already drafting replacements.`;
  } else if (respect >= 75) {
    briefingMood = ` Even Viktor Kroll knows you are the real threat today.`;
  }

  const reactionOverride =
    raceEvent === 'FINAL_LAP_PRESSURE'
      ? `One lap left, ${name}. Block noise, hit every apex.`
      : raceEvent === 'OVERTAKE_RIVAL'
        ? `Clean move, ${name}. Keep pushing that electric cyan gap.`
        : ep.radioTemplates.eventReaction.text;

  const liveRadioLines: StoryRadioLine[] = [
    {
      id: `ep${ep.episodeNumber}_r1`,
      speaker: ep.radioTemplates.lightsOut.speaker,
      role: getSpeakerRole(ep.radioTemplates.lightsOut.speaker),
      trigger: 'LIGHTS_OUT',
      text: interpolateDriverName(ep.radioTemplates.lightsOut.text, name),
    },
    {
      id: `ep${ep.episodeNumber}_r2`,
      speaker: ep.radioTemplates.lapMid.speaker,
      role: getSpeakerRole(ep.radioTemplates.lapMid.speaker),
      trigger: 'LAP_MID',
      text: interpolateDriverName(ep.radioTemplates.lapMid.text, name),
    },
    {
      id: `ep${ep.episodeNumber}_r3`,
      speaker: ep.radioTemplates.finalLap.speaker,
      role: getSpeakerRole(ep.radioTemplates.finalLap.speaker),
      trigger: 'FINAL_LAP',
      text: interpolateDriverName(ep.radioTemplates.finalLap.text, name),
    },
    {
      id: `ep${ep.episodeNumber}_r4`,
      speaker: ep.radioTemplates.eventReaction.speaker,
      role: getSpeakerRole(ep.radioTemplates.eventReaction.speaker),
      trigger: 'EVENT_REACTION',
      text: interpolateDriverName(reactionOverride, name),
    },
  ];

  const [optA, optB] = ep.choice.options;

  return {
    episode_title: `Episode ${ep.episodeNumber} — ${ep.shortTitle}`,
    visual_scene_cue: ep.visualSceneCue,
    pre_race_briefing: `${interpolateDriverName(ep.briefingTemplate, name)}${briefingMood}`,
    live_radio_lines: liveRadioLines,
    player_choice: {
      id: ep.choice.id,
      prompt: interpolateDriverName(ep.choice.prompt, name),
      trigger: ep.choice.trigger,
      options: [
        {
          ...optA,
          key: 'A',
          reactionLine: interpolateDriverName(optA.reactionLine, name),
        },
        {
          ...optB,
          key: 'B',
          reactionLine: interpolateDriverName(optB.reactionLine, name),
        },
      ],
    },
  };
}

export function applyStoryChoice(
  state: StoryState,
  episodeNumber: number,
  choiceKey: StoryChoiceKey
): { nextState: StoryState; option: StoryChoiceOption } {
  const ep = getEpisodeByNumber(episodeNumber);
  const rawOpt = choiceKey === 'A' ? ep.choice.options[0] : ep.choice.options[1];
  const option: StoryChoiceOption = {
    ...rawOpt,
    key: choiceKey,
    reactionLine: interpolateDriverName(rawOpt.reactionLine, state.playerUsername),
  };

  const prev = state.episodes[ep.episodeNumber] ?? {
    completed: false,
    bestFinish: null,
    choiceKey: null,
    targetMet: false,
    completedAt: null,
  };

  // Avoid farming stats by repeatedly applying the same episode choice
  const alreadyRecorded = prev.choiceKey !== null;
  const nextLoyalty = alreadyRecorded ? state.loyalty : clampStat(state.loyalty + option.loyaltyDelta);
  const nextRespect = alreadyRecorded ? state.respect : clampStat(state.respect + option.respectDelta);

  return {
    nextState: {
      ...state,
      loyalty: nextLoyalty,
      respect: nextRespect,
      episodes: {
        ...state.episodes,
        [ep.episodeNumber]: {
          ...prev,
          choiceKey,
        },
      },
    },
    option,
  };
}

export function completeStoryEpisode(
  state: StoryState,
  episodeNumber: number,
  finishPosition: number
): StoryState {
  const ep = getEpisodeByNumber(episodeNumber);
  const prev = state.episodes[ep.episodeNumber] ?? {
    completed: false,
    bestFinish: null,
    choiceKey: null,
    targetMet: false,
    completedAt: null,
  };
  const safeFinish = Math.max(1, Math.round(finishPosition));
  const targetMet = prev.targetMet || safeFinish <= ep.targetPosition;
  const bestFinish = prev.bestFinish === null ? safeFinish : Math.min(prev.bestFinish, safeFinish);
  const nextEpisode = Math.min(STORY_EPISODES.length, ep.episodeNumber + 1);

  return {
    ...state,
    selectedEpisode: Math.max(state.selectedEpisode, nextEpisode),
    episodes: {
      ...state.episodes,
      [ep.episodeNumber]: {
        ...prev,
        completed: true,
        bestFinish,
        targetMet,
        completedAt: new Date().toISOString(),
      },
    },
  };
}

export function getStoryEndingSummary(state: StoryState): {
  title: string;
  description: string;
} {
  const finaleChoice = state.episodes[15]?.choiceKey;
  if (finaleChoice === 'A') {
    return {
      title: 'Team Icon — Constructors’ Crown',
      description:
        'You shielded Julian Vance across the twilight finish to seal Valkyrie GP’s Constructors’ Trophy and cement your legacy.',
    };
  }
  if (finaleChoice === 'B') {
    return {
      title: 'Apex Sovereign — World Champion',
      description:
        'You swept past Julian and Viktor Kroll in Abu Dhabi to claim the Drivers’ World Championship on your own terms.',
    };
  }
  if (state.respect >= state.loyalty) {
    return {
      title: 'The Rogue Challenger',
      description:
        'Rivals fear your electric cyan nosecone while Vance Global scrambles to match your rising paddock leverage.',
    };
  }
  return {
    title: 'Valkyrie Standard-Bearer',
    description:
      'Disciplined pace and calm radio discipline keep Marcus and the factory mechanics firmly in your corner.',
  };
}

export function sanitizeStoryState(raw: unknown): StoryState {
  const fallback = createInitialStoryState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const playerUsername = normalizePlayerUsername(
    typeof obj.playerUsername === 'string' ? obj.playerUsername : DEFAULT_PLAYER_USERNAME
  );
  const loyalty = typeof obj.loyalty === 'number' ? clampStat(obj.loyalty) : 50;
  const respect = typeof obj.respect === 'number' ? clampStat(obj.respect) : 50;
  const selectedEpisode =
    typeof obj.selectedEpisode === 'number' && Number.isFinite(obj.selectedEpisode)
      ? Math.max(1, Math.min(STORY_EPISODES.length, Math.round(obj.selectedEpisode)))
      : 1;

  const rawEpisodes = obj.episodes && typeof obj.episodes === 'object' ? (obj.episodes as Record<string, unknown>) : {};
  const episodes: Record<number, EpisodeProgressRecord> = {};
  for (const ep of STORY_EPISODES) {
    const item = rawEpisodes[String(ep.episodeNumber)] as Record<string, unknown> | undefined;
    if (item && typeof item === 'object') {
      const choiceKey: StoryChoiceKey | null =
        item.choiceKey === 'A' || item.choiceKey === 'B' ? item.choiceKey : null;
      episodes[ep.episodeNumber] = {
        completed: Boolean(item.completed),
        bestFinish:
          typeof item.bestFinish === 'number' && Number.isFinite(item.bestFinish)
            ? Math.max(1, Math.round(item.bestFinish))
            : null,
        choiceKey,
        targetMet: Boolean(item.targetMet),
        completedAt: typeof item.completedAt === 'string' ? item.completedAt : null,
      };
    } else {
      episodes[ep.episodeNumber] = {
        completed: false,
        bestFinish: null,
        choiceKey: null,
        targetMet: false,
        completedAt: null,
      };
    }
  }

  return {
    playerUsername,
    loyalty,
    respect,
    selectedEpisode,
    episodes,
  };
}
