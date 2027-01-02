import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  Gamepad2,
  Layers,
  Map,
  Music,
  Play,
  Settings,
  Shield,
  SlidersHorizontal,
  Swords,
  Timer,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TeamLogo } from './TeamLogo';
import { LeaderboardPanel } from './LeaderboardPanel';
import { PWAInstallButton } from './PWAInstallButton';
import { AudioSettingsPanel } from './AudioSettingsPanel';
import { applyYearModelToTeam, getModelById, getModelsForTeam } from '../game/carModelsCatalog';
import {
  formatPerfDelta,
  getEffectiveTrackTempC,
  getTimeOfDayPerformance,
  resolveEffectiveTimeOfDay,
  TIME_OF_DAY_OPTIONS,
} from '../game/timeOfDay';
import {
  isNurburgringId,
  NURBURGRING_LAYOUT_META,
} from '../game/nurburgringLayouts';
import {
  DEFAULT_GRAPHIC_INTENSITY,
  getGraphicIntensityProfile,
  GRAPHIC_INTENSITY_LIST,
} from '../game/graphicsSettings';
import {
  AudioSettings,
  computeEngineUnlocks,
  DEFAULT_AUDIO_SETTINGS,
  EngineUnlocksMap,
} from '../game/audioSettings';
import {
  ChampionshipSeason,
  computeConstructorStandings,
  computeDriverStandings,
  getCompletedRoundsCount,
  getCurrentRoundIndex,
  isSeasonComplete,
  SEASON_CALENDAR,
} from '../game/championship';
import { CIRCUITS, CircuitDef } from '../game/circuits';
import {
  CustomLiveriesMap,
  LiveryChannel,
  resolveTeamLivery,
} from '../game/livery';
import { formatLapTime } from '../game/physics';
import {
  AssistMode,
  CircuitId,
  COMPOUND_META,
  DifficultyMode,
  RaceConfig,
  RecordsMap,
  TEAMS,
  TireCompound,
  WeatherMode,
} from '../game/types';

import {
  getCompletedEpisodesCount,
  getEpisodeByNumber,
  STORY_EPISODES,
  StoryState,
} from '../game/storyMode';
import { ScreenTransitionPhase } from './TransitionShutter';

type GarageTab = 'models' | 'story' | 'season' | 'track' | 'setup' | 'records' | 'controls' | 'settings';
type SteerMode = 'pads' | 'slider';

const STEER_STORAGE_KEY = 'apex_corsa_steer_mode_v1';
const LAP_OPTIONS = [1, 3, 5, 7] as const;

interface MainMenuProps {
  titleView: 'menu' | 'garage';
  transitionPhase: ScreenTransitionPhase;
  config: RaceConfig;
  records: RecordsMap;
  customLiveries: CustomLiveriesMap;
  championship: ChampionshipSeason | null;
  story: StoryState;
  musicMuted: boolean;
  sfxMuted: boolean;
  onSetTitleView: (view: 'menu' | 'garage') => void;
  onToggleMusic: () => void;
  onToggleMute: () => void;
  onChange: (partial: Partial<RaceConfig>) => void;
  onUpdateLiveryColor: (teamId: string, channel: LiveryChannel, hex: string) => void;
  onResetLivery: (teamId: string) => void;
  onStartMode: (mode: 'race' | 'timetrial', partial?: Partial<RaceConfig>) => void;
  onStartQualifying?: () => void;
  onStartChampionship: () => void;
  onRaceChampionshipRound: (roundIndex: number) => void;
  onOpenStandings: () => void;
  onOpenStory: () => void;
  onLaunchStoryEpisode: (episodeNumber: number) => void;
  onStoryTabChange?: (active: boolean) => void;
  onGarageCameraPreset?: (preset: 'hero' | 'front' | 'side' | 'rear' | 'top') => void;
  onToggleGarageAutoSpin?: (enabled: boolean) => void;
  garageLaunching?: boolean;
  accountSignedIn?: boolean;
  accountUid?: string | null;
  accountUsername?: string;
  onOpenAccount?: () => void;
  audioSettings?: AudioSettings;
  engineUnlocks?: EngineUnlocksMap;
  onChangeAudioSettings?: (partial: Partial<AudioSettings>) => void;
  onPreviewAudioRev?: () => void;
  onResetAudioSettings?: () => void;
}

function buildCircuitSvgPath(circuit: CircuitDef): string {
  const pts = circuit.waypoints;
  if (pts.length === 0) return '';
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = 84 / Math.max(spanX, spanZ);
  const ox = (100 - spanX * scale) / 2;
  const oz = (100 - spanZ * scale) / 2;
  return (
    pts
      .map((p, i) => {
        const x = (ox + (p.x - minX) * scale).toFixed(1);
        const y = (oz + (p.z - minZ) * scale).toFixed(1);
        return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ') + ' Z'
  );
}

function readSteerMode(): SteerMode {
  try {
    return window.localStorage.getItem(STEER_STORAGE_KEY) === 'slider' ? 'slider' : 'pads';
  } catch {
    return 'pads';
  }
}

export const MainMenu: React.FC<MainMenuProps> = ({
  titleView,
  transitionPhase,
  config,
  records,
  customLiveries,
  championship,
  story,
  musicMuted,
  sfxMuted,
  onSetTitleView,
  onToggleMusic,
  onToggleMute,
  onChange,
  onUpdateLiveryColor,
  onResetLivery,
  onStartMode,
  onStartQualifying,
  onStartChampionship,
  onRaceChampionshipRound,
  onOpenStandings,
  onOpenStory,
  onLaunchStoryEpisode,
  onStoryTabChange,
  onGarageCameraPreset,
  onToggleGarageAutoSpin,
  garageLaunching = false,
  accountSignedIn = false,
  accountUid = null,
  accountUsername = '',
  onOpenAccount,
  audioSettings,
  engineUnlocks,
  onChangeAudioSettings,
  onPreviewAudioRev,
  onResetAudioSettings,
}) => {
  const effectiveAudioSettings = audioSettings ?? DEFAULT_AUDIO_SETTINGS;
  const effectiveEngineUnlocks = engineUnlocks ?? computeEngineUnlocks(championship, story);
  const [tab, setTab] = useState<GarageTab>('models');
  const [eraOpen, setEraOpen] = useState(false);
  const eraRef = useRef<HTMLDivElement | null>(null);
  const eraTriggerRef = useRef<HTMLButtonElement | null>(null);
  const eraMenuRef = useRef<HTMLDivElement | null>(null);
  const eraDidAutoScrollRef = useRef(false);
  const [eraMenuStyle, setEraMenuStyle] = useState<React.CSSProperties | null>(null);
  const [recordsView, setRecordsView] = useState<'personal' | 'global'>('global');
  const [steerMode, setSteerMode] = useState<SteerMode>(() => (typeof window !== 'undefined' ? readSteerMode() : 'pads'));
  const [isSideDock, setIsSideDock] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth > window.innerHeight && window.innerHeight <= 520 : false
  );

  const computeEraMenuStyle = useCallback((): React.CSSProperties | null => {
    const trigger = eraTriggerRef.current;
    if (!trigger) return null;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 10;
    const gap = 8;
    const width = isSideDock
      ? Math.max(200, Math.min(rect.width, vw - pad * 2))
      : Math.min(295, vw - pad * 2);
    const left = Math.max(pad, Math.min(rect.left, vw - width - pad));
    const spaceAbove = rect.top - pad - gap;
    const spaceBelow = vh - rect.bottom - pad - gap;
    const openAbove = isSideDock
      ? spaceBelow < 150 && spaceAbove > spaceBelow
      : spaceAbove >= 150 || spaceAbove >= spaceBelow;
    const maxHeight = Math.max(120, Math.min(340, openAbove ? spaceAbove : spaceBelow));
    return {
      left: Math.round(left),
      width: Math.round(width),
      maxHeight: Math.round(maxHeight),
      ...(openAbove
        ? { bottom: Math.round(Math.max(pad, vh - rect.top + gap)) }
        : { top: Math.round(Math.max(pad, rect.bottom + gap)) }),
    };
  }, [isSideDock]);

  const applyEraMenuStyle = useCallback((next: React.CSSProperties | null) => {
    if (!next) {
      setEraMenuStyle(null);
      return;
    }
    setEraMenuStyle((prev) => {
      if (
        prev &&
        prev.left === next.left &&
        prev.width === next.width &&
        prev.maxHeight === next.maxHeight &&
        prev.top === next.top &&
        prev.bottom === next.bottom
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!eraOpen) {
      eraDidAutoScrollRef.current = false;
      return;
    }
    applyEraMenuStyle(computeEraMenuStyle());
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (eraRef.current?.contains(target)) return;
      if (eraMenuRef.current?.contains(target)) return;
      setEraOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEraOpen(false);
    };
    const onViewportChange = () => {
      applyEraMenuStyle(computeEraMenuStyle());
    };
    const onAnyScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && eraMenuRef.current && (target === eraMenuRef.current || eraMenuRef.current.contains(target))) {
        return;
      }
      applyEraMenuStyle(computeEraMenuStyle());
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    window.addEventListener('scroll', onAnyScroll, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('orientationchange', onViewportChange);
      window.removeEventListener('scroll', onAnyScroll, { capture: true });
    };
  }, [eraOpen, computeEraMenuStyle, applyEraMenuStyle]);

  useEffect(() => {
    if (!eraOpen || !eraMenuRef.current || eraDidAutoScrollRef.current) return;
    eraDidAutoScrollRef.current = true;
    const selectedBtn = eraMenuRef.current.querySelector('[aria-selected="true"]') as HTMLElement | null;
    if (selectedBtn) {
      selectedBtn.scrollIntoView({ block: 'nearest' });
    }
  }, [eraOpen]);

  useEffect(() => {
    setEraOpen(false);
  }, [tab, config.teamId, titleView]);

  useEffect(() => {
    const update = () => {
      setIsSideDock(window.innerWidth > window.innerHeight && window.innerHeight <= 520);
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  useEffect(() => {
    onStoryTabChange?.(titleView === 'garage' && tab === 'story');
  }, [titleView, tab, onStoryTabChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !eraOpen && titleView === 'garage' && transitionPhase === 'idle') {
        e.preventDefault();
        onSetTitleView('menu');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [titleView, transitionPhase, onSetTitleView, eraOpen]);

  const handleSteerMode = (mode: SteerMode) => {
    setSteerMode(mode);
    try {
      window.localStorage.setItem(STEER_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  // Silence unused prop lint while preserving external API signature
  void onUpdateLiveryColor;
  void onResetLivery;
  void onGarageCameraPreset;
  void onToggleGarageAutoSpin;

  const isStoryGaragePreview = titleView === 'garage' && tab === 'story';
  const activeCircuit = CIRCUITS.find((c) => c.id === config.circuitId) ?? CIRCUITS[0];
  const baseTeam =
    (isStoryGaragePreview ? TEAMS.find((t) => t.id === 'valkyrie') : TEAMS.find((t) => t.id === config.teamId)) ??
    TEAMS[0];
  const teamModels = getModelsForTeam(baseTeam.id);
  const activeModel = getModelById(baseTeam.id, isStoryGaragePreview ? undefined : config.modelId);
  const modeledTeam = isStoryGaragePreview
    ? baseTeam
    : applyYearModelToTeam(baseTeam, activeModel?.id);
  const activeTeam = isStoryGaragePreview
    ? modeledTeam
    : resolveTeamLivery(modeledTeam, customLiveries[baseTeam.id]);
  const activeCompound = COMPOUND_META[config.compound];

  const isGarageExiting =
    transitionPhase === 'to-menu-out' ||
    transitionPhase === 'to-race-out' ||
    transitionPhase === 'to-tt-out';

  const logoAnim =
    transitionPhase === 'to-garage-out'
      ? 'anim-logo-exit'
      : transitionPhase === 'to-menu-in' || transitionPhase === 'menu-arrive'
        ? 'anim-logo-enter'
        : '';
  const barAnim =
    transitionPhase === 'to-garage-out'
      ? 'anim-bar-exit'
      : transitionPhase === 'to-menu-in' || transitionPhase === 'menu-arrive'
        ? 'anim-bar-enter'
        : '';
  const audioOpacity =
    transitionPhase === 'to-garage-out'
      ? 'opacity-0'
      : transitionPhase === 'menu-arrive'
        ? 'anim-audio-enter'
        : 'opacity-100';

  const topBarAnim =
    transitionPhase === 'to-garage-in'
      ? 'anim-topbar-enter'
      : isGarageExiting
        ? 'anim-topbar-exit'
        : '';
  const dockAnim =
    transitionPhase === 'to-garage-in'
      ? 'anim-dock-enter'
      : isGarageExiting
        ? 'anim-dock-exit'
        : '';

  const seasonRoundIdx = championship ? getCurrentRoundIndex(championship) : -1;
  const seasonCompletedCount = championship ? getCompletedRoundsCount(championship) : 0;
  const seasonDone = championship ? isSeasonComplete(championship) : false;
  const playerDriverRow = championship
    ? computeDriverStandings(championship).find((r) => r.isPlayer) ?? null
    : null;
  const playerConstructorRow = championship
    ? computeConstructorStandings(championship).find((r) => r.isPlayer) ?? null
    : null;

  const storyCompleted = getCompletedEpisodesCount(story);
  const activeStoryEp = getEpisodeByNumber(story.selectedEpisode);

  const tabs: Array<{ id: GarageTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'models', label: 'Models', icon: Layers },
    { id: 'story', label: 'Story', icon: BookOpen },
    { id: 'season', label: 'Season', icon: Flag },
    { id: 'track', label: 'Track', icon: Map },
    { id: 'setup', label: 'Setup', icon: SlidersHorizontal },
    { id: 'records', label: 'Records', icon: Trophy },
    { id: 'controls', label: 'Controls', icon: Gamepad2 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <>
      {titleView === 'menu' ? (
        /* =====================================================================
           VIEW 1: CINEMATIC SUNSET MAIN MENU — Single "ENTER GARAGE" Action Bar
           ===================================================================== */
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between overflow-hidden">
        {/* Adaptive atmospheric contrast scrim so APEX CORSA stays crisp over every track, gantry & sky */}
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            opacity: transitionPhase === 'to-garage-out' ? 0.35 : 1,
            background:
              'linear-gradient(180deg, rgba(8,10,16,0.72) 0%, rgba(12,10,12,0.34) 30%, rgba(28,10,6,0.08) 58%, rgba(10,7,8,0.68) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            opacity: transitionPhase === 'to-garage-out' ? 0.25 : 1,
            background:
              'radial-gradient(ellipse 68% 58% at 24% 40%, rgba(255, 196, 86, 0.22) 0%, rgba(242, 128, 36, 0.06) 52%, rgba(8, 10, 16, 0.24) 100%)',
          }}
        />

        {/* Top-right subtle audio controls with comfortable mobile tap targets */}
        <div
          className={`relative z-10 flex items-center justify-end gap-2 w-full transition-opacity duration-250 ${audioOpacity}`}
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingRight: 'max(0.875rem, env(safe-area-inset-right))',
            paddingLeft: 'max(0.875rem, env(safe-area-inset-left))',
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMusic();
            }}
            title={musicMuted ? 'Enable music' : 'Mute music'}
            aria-label={musicMuted ? 'Play background music' : 'Mute background music'}
            className="pointer-events-auto h-9 px-3 rounded-lg border border-white/25 backdrop-blur-md flex items-center gap-1.5 text-[11px] font-semibold text-white hover:border-white/55 cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(10, 14, 22, 0.58)' }}
          >
            <Music className={`w-3.5 h-3.5 ${musicMuted || sfxMuted ? 'text-white/40' : 'text-amber-300'}`} />
            <span className="hidden sm:inline">{musicMuted ? 'Music Off' : 'Music'}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            title={sfxMuted ? 'Unmute audio' : 'Mute audio'}
            aria-label={sfxMuted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto w-9 h-9 rounded-lg border border-white/25 backdrop-blur-md flex items-center justify-center text-white hover:border-white/55 cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(10, 14, 22, 0.58)' }}
          >
            {sfxMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* High-contrast APEX CORSA Speedmark legible across every circuit, gantry, sunset & night sky */}
        <div className="relative z-10 flex-1 flex flex-col items-center sm:items-start justify-start sm:justify-center px-4 sm:px-[6%] lg:px-[8%] pt-4 sm:pt-0 pb-10 sm:pb-16">
          <div className={`relative flex flex-col items-center sm:items-start ${logoAnim}`}>
            {/* Subtle feathered contrast backing so wordmark never fights busy gantries or lights */}
            <div
              className="absolute -inset-x-6 -inset-y-3 rounded-2xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse 62% 58% at 50% 50%, rgba(6, 9, 15, 0.62) 0%, rgba(6, 9, 15, 0.24) 58%, rgba(6, 9, 15, 0) 100%)',
              }}
            />
            <svg
              viewBox="0 0 600 156"
              className="relative w-[min(86vw,340px)] sm:w-[415px] md:w-[505px] lg:w-[555px] [@media(max-height:520px)]:w-[290px] h-auto select-none"
              style={{
                filter:
                  'drop-shadow(0 3px 12px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 24px rgba(0, 0, 0, 0.55))',
              }}
              aria-label="Apex Corsa Grand Prix"
              role="img"
            >
              <path d="M16 80 L64 16 L106 16 L58 80 Z" fill="#e10600" stroke="rgba(0,0,0,0.55)" strokeWidth="2" />
              <path d="M70 80 L103 34 L130 34 L97 80 Z" fill="#f8fafc" stroke="rgba(0,0,0,0.5)" strokeWidth="1.5" />
              <text
                x="130"
                y="80"
                fill="#f8fafc"
                stroke="#070a10"
                strokeWidth="4"
                paintOrder="stroke fill"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontStyle="italic"
                fontSize="74"
                letterSpacing="3"
              >
                APEX
              </text>
              <text
                x="336"
                y="80"
                fill="#f8fafc"
                stroke="#070a10"
                strokeWidth="4"
                paintOrder="stroke fill"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontStyle="italic"
                fontSize="74"
                letterSpacing="3"
              >
                CORSA
              </text>
              <rect x="18" y="95" width="562" height="4.5" rx="1" fill="#e10600" />
              <text
                x="299"
                y="134"
                textAnchor="middle"
                fill="#f1f5f9"
                stroke="#070a10"
                strokeWidth="3.5"
                paintOrder="stroke fill"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontSize="29"
                letterSpacing="14"
              >
                GRAND PRIX
              </text>
            </svg>
          </div>
        </div>

        {/* Sleek mobile-first "ENTER GARAGE" launch bar with safe-area padding */}
        <div
          className={`relative z-10 w-full px-4 sm:px-0 pointer-events-auto ${barAnim}`}
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            data-enter-garage="true"
            disabled={transitionPhase !== 'idle'}
            onClick={() => onSetTitleView('garage')}
            className="group w-full sm:rounded-none rounded-xl h-[54px] sm:h-[58px] [@media(max-height:520px)]:h-[48px] border sm:border-x-0 border-amber-200/45 hover:border-white/80 backdrop-blur-md flex items-center justify-center gap-3 cursor-pointer disabled:cursor-default transition-all shadow-[0_10px_32px_rgba(0,0,0,0.52)]"
            style={{
              background:
                'linear-gradient(90deg, rgba(24,14,12,0.86) 0%, rgba(182,38,16,0.86) 35%, rgba(214,96,24,0.84) 68%, rgba(24,14,12,0.88) 100%)',
            }}
          >
            <Play className="w-4 h-4 fill-white text-white group-hover:scale-110 transition-transform" />
            <span className="font-display italic font-bold text-base sm:text-[19px] [@media(max-height:520px)]:text-base tracking-[0.18em] text-white uppercase border-b-2 border-white/85 pb-[1px]">
              Enter Garage
            </span>
            <ChevronRight className="w-5 h-5 text-white/90 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>

        </div>
      ) : (
        /* =====================================================================
           VIEW 2: 3D WAREHOUSE GARAGE SHOWROOM — Live Turntable Car + Bottom Options
           ===================================================================== */
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between overflow-hidden">
      <div
        className={`relative z-10 shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 w-full transition-opacity duration-300 ${garageLaunching ? 'opacity-0 pointer-events-none' : 'opacity-100'} ${topBarAnim}`}
        style={{
          paddingTop: 'max(0.6rem, env(safe-area-inset-top))',
          paddingRight: isSideDock ? 'calc(min(336px, 46vw) + 0.75rem)' : 'max(0.75rem, env(safe-area-inset-right))',
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            disabled={transitionPhase !== 'idle'}
            onClick={() => onSetTitleView('menu')}
            className="pointer-events-auto h-8 px-2.5 rounded border border-white/20 hover:border-white/50 flex items-center gap-1 text-xs font-display font-bold uppercase tracking-wider text-white cursor-pointer disabled:cursor-default shrink-0 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(12, 16, 23, 0.86)' }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Menu
          </button>

          <div
            className="flex items-center gap-2 min-w-0 px-2.5 py-1 rounded border border-white/15"
            style={{ backgroundColor: 'rgba(12, 16, 23, 0.84)' }}
          >
            <TeamLogo
              teamId={activeTeam.id}
              variant={activeTeam.logoVariant}
              onDark
              className={
                activeTeam.id === 'volt' && activeTeam.logoVariant !== 'kick-sauber'
                  ? 'w-7 h-5 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                  : 'w-6 h-6 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
              }
            />
            <div className="min-w-0 leading-tight">
              <div className="font-display italic font-bold text-xs sm:text-sm text-white tracking-wide truncate">
                {activeTeam.name}
              </div>
              <div className="hidden sm:block text-[10px] text-slate-300 tracking-wide tabular-nums whitespace-nowrap">
                {activeModel ? `${activeModel.year} · ` : ''}{activeCircuit.shortName} · {config.laps} {config.laps === 1 ? 'Lap' : 'Laps'} · {activeCompound.label}
              </div>
            </div>
          </div>

          {championship && (
            <button
              type="button"
              onClick={onOpenStandings}
              className="pointer-events-auto hidden md:flex items-center gap-1.5 h-8 px-2.5 rounded border border-amber-300/35 hover:border-amber-300/75 text-[10.5px] font-display font-bold uppercase tracking-wider text-amber-200 cursor-pointer shrink-0 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(18, 14, 8, 0.82)' }}
            >
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              {seasonDone
                ? `Season Done · P${playerDriverRow?.rank ?? '-'}`
                : `Season R${Math.min(championship.rounds.length, seasonRoundIdx + 1)}/${championship.rounds.length} · ${playerDriverRow?.points ?? 0} pts`}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMusic();
            }}
            aria-label={musicMuted ? 'Play background music' : 'Mute background music'}
            className="h-8 px-2.5 rounded border border-white/20 flex items-center gap-1.5 text-[11px] font-semibold text-slate-100 hover:border-white/45 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'rgba(12, 16, 23, 0.86)' }}
          >
            <Music className={`w-3.5 h-3.5 ${musicMuted || sfxMuted ? 'text-slate-500' : 'text-amber-300'}`} />
            <span className="hidden sm:inline">{musicMuted ? 'Music Off' : 'Music'}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={sfxMuted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 rounded border border-white/20 flex items-center justify-center text-slate-100 hover:border-white/45 cursor-pointer"
            style={{ backgroundColor: 'rgba(12, 16, 23, 0.86)' }}
          >
            {sfxMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* STUDIO OPTIONS DOCK — Clean right-side panel on short landscape, bottom dock on desktop/portrait */}
      <div
        className={`relative z-10 w-full min-h-0 flex flex-col transition-opacity duration-300 ${
          garageLaunching ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div
          className={`pointer-events-auto transition-[border-color,box-shadow] duration-300 backdrop-blur-md ${dockAnim} ${
            isSideDock
              ? 'fixed top-0 right-0 bottom-0 z-20 w-[330px] max-w-[45vw] border-l px-2.5 py-2 overflow-y-auto overflow-x-hidden shadow-[-16px_0_40px_rgba(0,0,0,0.55)]'
              : 'relative z-10 w-full max-h-[calc(100dvh-54px)] overflow-y-auto overflow-x-hidden border-t-2 px-2.5 sm:px-4 pt-1.5 pb-1.5 sm:pt-2 sm:pb-2 shadow-[0_-14px_38px_rgba(0,0,0,0.52)]'
          }`}
          style={(() => {
            const hex = (activeTeam.primary || '#e10600').replace('#', '');
            const num = hex.length === 6 ? parseInt(hex, 16) : 0xe10600;
            const r = (num >> 16) & 255;
            const g = (num >> 8) & 255;
            const b = num & 255;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const borderHex = lum < 36 ? (activeTeam.accent || '#94a3b8') : activeTeam.primary;
            return {
              background:
                'linear-gradient(180deg, rgba(10, 14, 22, 0.62) 0%, rgba(7, 10, 16, 0.78) 100%)',
              WebkitBackdropFilter: 'blur(18px) saturate(145%)',
              backdropFilter: 'blur(18px) saturate(145%)',
              ...(isSideDock
                ? {
                    borderLeftColor: borderHex,
                    boxShadow: `-16px 0 40px rgba(0,0,0,0.55), inset 1px 0 0 ${borderHex}66`,
                    paddingTop: 'max(0.45rem, env(safe-area-inset-top))',
                    paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
                    paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom))',
                  }
                : {
                    borderTopColor: borderHex,
                    boxShadow: `0 -14px 38px rgba(0,0,0,0.5), 0 -1px 20px ${borderHex}4d, inset 0 1px 0 ${borderHex}66`,
                    paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom))',
                  }),
            };
          })()}
        >
        <div className={`${isSideDock ? 'flex flex-col gap-1.5 w-full min-w-0' : 'max-w-[1180px] mx-auto flex flex-col gap-1.5 sm:gap-2'}`}>
          {/* Tab Bar + Primary Race Launch Buttons */}
          <div className={`flex ${isSideDock ? 'flex-col-reverse gap-1.5' : 'flex-wrap sm:flex-nowrap items-center justify-between gap-2'} border-b border-white/10 pb-2 min-w-0 w-full`}>
            <div
              className={`${
                isSideDock
                  ? 'grid grid-cols-4 gap-1 w-full'
                  : 'flex flex-nowrap items-center justify-start gap-1 w-full sm:w-auto sm:flex-1 overflow-x-auto no-scrollbar'
              } min-w-0 p-0.5 rounded-md bg-white/[0.03] border border-white/[0.08]`}
            >
              {tabs.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-garage-tab={id}
                    onClick={() => setTab(id)}
                    className={`${
                      isSideDock
                        ? 'h-7 px-1 text-[9.5px] tracking-tight'
                        : 'h-8 sm:h-8 [@media(max-height:520px)]:h-7 px-2.5 sm:px-2.5 lg:px-3 [@media(max-height:520px)]:px-2 text-[10.5px] sm:text-[10.5px] lg:text-[11px] tracking-wide lg:tracking-wider [@media(max-height:520px)]:tracking-normal flex-none shrink-0'
                    } rounded flex items-center justify-center gap-1 lg:gap-1.5 font-display font-bold uppercase whitespace-nowrap cursor-pointer transition-colors min-w-0 ${
                      active
                        ? 'bg-white text-slate-950'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.07]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 hidden lg:block [@media(max-height:520px)]:hidden shrink-0" />
                    <span className={isSideDock ? 'truncate' : 'whitespace-nowrap'}>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className={`${isSideDock ? 'grid grid-cols-[auto_auto_1fr] gap-1.5 w-full' : 'flex items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto shrink-0'}`}>
              {!isSideDock && (
                <div className="sm:hidden flex items-center gap-1.5 min-w-0 pr-1">
                  <span
                    className="w-1.5 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: activeTeam.primary }}
                  />
                  <span className="font-display italic font-bold text-[11px] uppercase tracking-wide text-slate-100 truncate">
                    {activeTeam.name}
                  </span>
                </div>
              )}
              <div className={`${isSideDock ? 'contents' : 'flex items-center gap-1.5 shrink-0'}`}>
              {onStartQualifying && (
                <button
                  type="button"
                  data-start-qualifying="true"
                  disabled={transitionPhase !== 'idle'}
                  onClick={onStartQualifying}
                  className="h-8 [@media(max-height:520px)]:h-7 px-2.5 lg:px-2.5 rounded border border-amber-300/40 bg-amber-500/12 hover:bg-amber-500/22 text-amber-200 font-display font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:cursor-default"
                >
                  <Flag className="w-3 h-3 text-amber-300 shrink-0" />
                  <span className="hidden lg:inline [@media(max-height:520px)]:hidden">Qualify</span>
                  <span className="lg:hidden [@media(max-height:520px)]:inline">Q</span>
                </button>
              )}
              <button
                type="button"
                disabled={transitionPhase !== 'idle'}
                onClick={() => onStartMode('timetrial')}
                className="h-8 [@media(max-height:520px)]:h-7 px-2.5 lg:px-3 rounded border border-white/20 bg-white/[0.06] hover:bg-white/[0.14] text-white font-display font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:cursor-default"
              >
                <Timer className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span className="hidden lg:inline [@media(max-height:520px)]:hidden">Time Trial</span>
                <span className="lg:hidden [@media(max-height:520px)]:inline">TT</span>
              </button>
              <button
                type="button"
                data-start="true"
                disabled={transitionPhase !== 'idle'}
                onClick={() => onStartMode('race')}
                className="h-8 [@media(max-height:520px)]:h-7 px-3 lg:px-5 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-default shadow-[0_4px_14px_rgba(225,6,0,0.42)]"
              >
                <Play className="w-3.5 h-3.5 fill-white shrink-0" />
                Race
              </button>
              </div>
            </div>
          </div>

          {/* ACTIVE TAB CONTENT */}
          <div key={tab} className="min-h-[68px] w-full min-w-0 flex flex-col justify-center anim-tab-fade">
            {tab === 'models' && (
              <div className="flex flex-col gap-2">
                {/* Row 1: Single compact horizontal scrollable Team Constructor Picker (12 teams) */}
                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-0.5 min-w-0">
                  {TEAMS.map((baseT) => {
                    const t = resolveTeamLivery(baseT, customLiveries[baseT.id]);
                    const selected = t.id === config.teamId;
                    const defaultModel = getModelsForTeam(t.id)[0];
                    return (
                      <button
                        key={t.id}
                        type="button"
                        title={`${t.name} (#${t.number})`}
                        aria-label={`Select team ${t.name}`}
                        onClick={() => onChange({ teamId: t.id, modelId: defaultModel?.id })}
                        className={`relative shrink-0 ${
                          isSideDock
                            ? 'w-[42px] h-8'
                            : 'w-[46px] sm:w-auto sm:flex-1 h-8 [@media(max-height:520px)]:h-7'
                        } rounded-md border flex items-center justify-center px-0.5 overflow-hidden transition-transform cursor-pointer ${
                          selected
                            ? 'border-white ring-1 ring-white scale-[1.04] z-10 shadow-[0_0_12px_rgba(255,255,255,0.28)]'
                            : 'border-white/20 opacity-88 hover:opacity-100 hover:border-white/50'
                        }`}
                        style={{
                          background:
                            t.id === 'carbon'
                              ? 'linear-gradient(135deg, #f4f6fa 0%, #e5e9f0 56%, #14171c 100%)'
                              : t.id === 'cobalt'
                                ? 'linear-gradient(135deg, #eef2ff 0%, #1652cc 52%, #092666 100%)'
                                : t.id === 'volt'
                                  ? selected && activeTeam.logoVariant === 'kick-sauber'
                                    ? 'linear-gradient(135deg, #0d1218 0%, #142214 58%, #39ff14 100%)'
                                    : 'linear-gradient(135deg, #cfd6de 0%, #262b35 58%, #101218 100%)'
                                  : t.primary,
                        }}
                      >
                        <TeamLogo
                          teamId={t.id}
                          variant={selected ? activeTeam.logoVariant : undefined}
                          className={
                            t.id === 'volt' && !(selected && activeTeam.logoVariant === 'kick-sauber')
                              ? 'w-[28px] h-[18px] [@media(max-height:520px)]:w-[22px] [@media(max-height:520px)]:h-[15px] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                              : 'w-[24px] h-[24px] [@media(max-height:520px)]:w-[20px] [@media(max-height:520px)]:h-[20px] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                          }
                        />
                        <span
                          className="absolute right-0 top-0 bottom-0 w-1 shrink-0"
                          style={{
                            backgroundColor:
                              selected && t.id === 'volt' && activeTeam.logoVariant === 'kick-sauber'
                                ? activeTeam.accent
                                : t.accent,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Row 2: Compact Era Selector (opens car years & era liveries) + Tire Compound */}
                <div className={`flex flex-col ${isSideDock ? 'gap-2' : 'sm:flex-row sm:items-center justify-between gap-2'}`}>
                  <div ref={eraRef} className="relative flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 shrink-0">
                      Era
                    </span>
                    <button
                      ref={eraTriggerRef}
                      type="button"
                      data-era-trigger="true"
                      aria-haspopup="listbox"
                      aria-expanded={eraOpen}
                      onClick={() => {
                        setEraOpen((prev) => {
                          if (!prev) {
                            setEraMenuStyle(computeEraMenuStyle());
                          }
                          return !prev;
                        });
                      }}
                      className={`h-8 [@media(max-height:520px)]:h-7 min-w-[170px] ${
                        isSideDock ? 'flex-1' : 'sm:min-w-[230px]'
                      } px-2.5 rounded border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        eraOpen
                          ? 'bg-white text-slate-950 border-white font-bold'
                          : 'bg-white/[0.06] text-white border-white/20 hover:border-white/45 hover:bg-white/[0.11]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {activeModel && (
                          <span
                            className="w-4 h-3 rounded-[2px] border overflow-hidden flex shrink-0"
                            style={{
                              borderColor: eraOpen ? 'rgba(15,23,42,0.35)' : 'rgba(255,255,255,0.4)',
                            }}
                          >
                            <span className="flex-1 h-full" style={{ backgroundColor: activeModel.primary }} />
                            <span className="w-[5px] h-full" style={{ backgroundColor: activeModel.accent }} />
                          </span>
                        )}
                        <span className="font-mono-num text-[11px] font-bold tabular-nums shrink-0">
                          {activeModel?.year ?? 2026}
                        </span>
                        <span className="font-display text-[11px] font-bold tracking-wide truncate">
                          {activeModel?.chassisCode ?? activeTeam.chassisCode}
                        </span>
                        {activeModel?.brandName && (
                          <span
                            className={`hidden sm:inline text-[9.5px] font-semibold uppercase tracking-wider truncate ${
                              eraOpen
                                ? 'text-slate-600'
                                : activeModel.logoVariant === 'kick-sauber'
                                  ? 'text-[#39ff14]'
                                  : 'text-slate-400'
                            }`}
                          >
                            {activeModel.brandName}
                          </span>
                        )}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                          eraOpen ? 'rotate-180 text-slate-700' : 'text-slate-300'
                        }`}
                      />
                    </button>

                    {eraOpen && eraMenuStyle && typeof document !== 'undefined' &&
                      createPortal(
                        <>
                          <div
                            aria-hidden="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEraOpen(false);
                            }}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="fixed inset-0 z-[89] bg-black/28 backdrop-blur-[1px]"
                          />
                          <div
                            ref={eraMenuRef}
                            role="listbox"
                            aria-label="Select Car Era"
                            data-era-menu="true"
                            onWheel={(e) => e.stopPropagation()}
                            onTouchMove={(e) => e.stopPropagation()}
                            style={{
                              ...eraMenuStyle,
                              WebkitOverflowScrolling: 'touch',
                              borderTopColor: (() => {
                                const hex = (activeTeam.primary || '#e10600').replace('#', '');
                                const num = hex.length === 6 ? parseInt(hex, 16) : 0xe10600;
                                const r = (num >> 16) & 255;
                                const g = (num >> 8) & 255;
                                const b = num & 255;
                                return 0.299 * r + 0.587 * g + 0.114 * b < 36
                                  ? activeTeam.accent || '#94a3b8'
                                  : activeTeam.primary;
                              })(),
                            }}
                            className="fixed z-[90] rounded-lg border border-white/25 border-t-2 bg-[#0c1017]/[0.96] backdrop-blur-md shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-y-auto overscroll-contain touch-pan-y era-scroll px-1.5 pb-1.5"
                          >
                            <div className="sticky top-0 z-10 -mx-1.5 px-3 py-1.5 mb-1 text-[9.5px] font-semibold uppercase tracking-widest text-slate-400 border-b border-white/10 bg-[#0c1017] flex items-center justify-between">
                              <span>{baseTeam.name.replace(/\s+\S+.*$/, '')} Eras</span>
                              <span>{teamModels.length} Years</span>
                            </div>
                            <div className="flex flex-col gap-0.5">
                              {teamModels.map((m) => {
                                const isSelected = activeModel?.id === m.id;
                                const isKick = m.logoVariant === 'kick-sauber';
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    data-year-model={m.id}
                                    onClick={() => {
                                      onChange({ teamId: baseTeam.id, modelId: m.id });
                                      setEraOpen(false);
                                    }}
                                    className={`min-h-[38px] shrink-0 w-full px-2.5 rounded-md flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                                      isSelected
                                        ? 'bg-white text-slate-950 font-bold shadow-[0_2px_10px_rgba(255,255,255,0.2)]'
                                        : 'text-slate-200 hover:bg-white/[0.10] active:bg-white/[0.16]'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span
                                        className="w-4 h-3 rounded-[2px] border overflow-hidden flex shrink-0"
                                        style={{
                                          borderColor: isSelected
                                            ? 'rgba(15,23,42,0.35)'
                                            : 'rgba(255,255,255,0.35)',
                                        }}
                                      >
                                        <span className="flex-1 h-full" style={{ backgroundColor: m.primary }} />
                                        <span className="w-[5px] h-full" style={{ backgroundColor: m.accent }} />
                                      </span>
                                      <span className="font-mono-num text-[11px] font-bold tabular-nums w-9 shrink-0">
                                        {m.year}
                                      </span>
                                      <span className="font-display text-[11.5px] font-bold tracking-wide truncate">
                                        {m.chassisCode}
                                      </span>
                                    </span>
                                    {m.brandName ? (
                                      <span
                                        className={`text-[9.5px] font-bold uppercase tracking-wider shrink-0 ${
                                          isSelected
                                            ? isKick
                                              ? 'text-emerald-700'
                                              : 'text-slate-600'
                                            : isKick
                                              ? 'text-[#39ff14]'
                                              : 'text-slate-400'
                                        }`}
                                      >
                                        {m.brandName}
                                      </span>
                                    ) : (
                                      <span
                                        className={`text-[9px] uppercase tracking-wider shrink-0 ${
                                          isSelected ? 'text-slate-500' : 'text-slate-400'
                                        }`}
                                      >
                                        {m.wingSpec === 'modern-2026'
                                          ? '2026 Aero'
                                          : m.wingSpec === 'ground-effect'
                                            ? 'Ground Effect'
                                            : 'Classic'}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </>,
                        document.body
                      )}
                  </div>

                  <div className={`flex items-center gap-1 ${isSideDock ? 'grid grid-cols-3 w-full' : 'shrink-0'}`}>
                    {!isSideDock && (
                      <span className="hidden lg:inline text-[10px] font-semibold uppercase tracking-widest text-slate-400 mr-1">
                        Tires
                      </span>
                    )}
                    {(['soft', 'medium', 'hard'] as TireCompound[]).map((c) => {
                      const meta = COMPOUND_META[c];
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onChange({ compound: c })}
                          className={`h-8 [@media(max-height:520px)]:h-7 px-2.5 rounded border text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            config.compound === c
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'story' && (
              <div className={`flex flex-col ${isSideDock ? 'gap-2 w-full min-w-0' : 'sm:flex-row sm:items-center justify-between gap-2.5'}`}>
                <div className={`${isSideDock ? 'flex flex-col gap-1.5 w-full min-w-0' : 'flex items-center gap-2 flex-1 min-w-0 overflow-x-auto'}`}>
                  <div className={`rounded border border-[#00e5ff]/45 bg-[#00e5ff]/10 px-2.5 py-1.5 ${isSideDock ? 'w-full min-w-0' : 'shrink-0'}`}>
                    <div className="text-[9px] uppercase tracking-wider text-[#00e5ff] font-display font-bold">
                      Apex & Ashes · {storyCompleted}/{STORY_EPISODES.length}
                    </div>
                    <div className={`font-display italic font-bold text-xs text-white ${isSideDock ? 'truncate' : 'whitespace-nowrap'}`}>
                      Ep {activeStoryEp.episodeNumber}: {activeStoryEp.shortTitle}
                    </div>
                  </div>

                  <div className={`rounded border border-white/12 bg-white/[0.04] px-2.5 py-1.5 ${isSideDock ? 'grid grid-cols-2 gap-2 w-full' : 'shrink-0 flex items-center gap-2.5'}`}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Shield className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                      <div className="leading-tight">
                        <div className="text-[8.5px] uppercase tracking-wider text-slate-400">Loyalty</div>
                        <div className="font-mono-num text-[11px] font-bold text-white">{story.loyalty}</div>
                      </div>
                    </div>
                    {!isSideDock && <div className="w-px h-5 bg-white/10" />}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Swords className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <div className="leading-tight">
                        <div className="text-[8.5px] uppercase tracking-wider text-slate-400">Respect</div>
                        <div className="font-mono-num text-[11px] font-bold text-white">{story.respect}</div>
                      </div>
                    </div>
                  </div>

                  <div className={`rounded border border-white/12 bg-white/[0.04] px-2.5 py-1.5 ${isSideDock ? 'w-full' : 'shrink-0 hidden sm:flex items-center gap-2'}`}>
                    <div className="leading-tight">
                      <div className="text-[8.5px] uppercase tracking-wider text-amber-300 font-semibold">
                        Engine Unlocks
                      </div>
                      <div className="text-[10.5px] font-mono-num text-slate-200 whitespace-nowrap">
                        <span className={effectiveEngineUnlocks.v10.unlocked ? 'text-emerald-300 font-bold' : ''}>
                          V10 {effectiveEngineUnlocks.v10.unlocked ? '✓' : `${effectiveEngineUnlocks.v10.storyGoal?.current ?? 0}/${effectiveEngineUnlocks.v10.storyGoal?.target ?? 5}`}
                        </span>
                        <span className="mx-1.5 text-white/25">·</span>
                        <span className={effectiveEngineUnlocks.v12.unlocked ? 'text-emerald-300 font-bold' : ''}>
                          V12 {effectiveEngineUnlocks.v12.unlocked ? '✓' : `${effectiveEngineUnlocks.v12.storyGoal?.current ?? 0}/${effectiveEngineUnlocks.v12.storyGoal?.target ?? 15}`}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={`${isSideDock ? 'grid grid-cols-2 gap-1.5 w-full' : 'flex items-center gap-1.5 shrink-0'}`}>
                  <button
                    type="button"
                    data-open-story="true"
                    onClick={onOpenStory}
                    className="h-9 px-3 rounded border border-[#00e5ff]/45 bg-[#00e5ff]/10 hover:bg-[#00e5ff]/20 text-[#00e5ff] font-display font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    Story Hub
                  </button>
                  <button
                    type="button"
                    data-quick-launch-story="true"
                    disabled={transitionPhase !== 'idle'}
                    onClick={() => onLaunchStoryEpisode(activeStoryEp.episodeNumber)}
                    className="h-9 px-3 rounded bg-[#00e5ff] hover:bg-[#38ecff] text-slate-950 font-display italic font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default shadow-[0_4px_14px_rgba(0,229,255,0.35)] whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-slate-950 shrink-0" />
                    Race Ep {activeStoryEp.episodeNumber}
                  </button>
                </div>
              </div>
            )}

            {tab === 'season' && (
              <div className={`flex flex-col ${isSideDock ? 'gap-2 w-full min-w-0' : 'sm:flex-row sm:items-center justify-between gap-2.5'}`}>
                {!championship ? (
                  <>
                    <div
                      className={
                        isSideDock
                          ? 'grid grid-cols-2 gap-1.5 w-full'
                          : 'flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 flex-1 min-w-0'
                      }
                    >
                      {SEASON_CALENDAR.map((entry, idx) => {
                        const c = CIRCUITS.find((ci) => ci.id === entry.circuitId) ?? CIRCUITS[0];
                        const isOddLast =
                          isSideDock &&
                          SEASON_CALENDAR.length % 2 === 1 &&
                          idx === SEASON_CALENDAR.length - 1;
                        return (
                          <div
                            key={entry.circuitId}
                            className={`rounded border border-white/15 bg-white/[0.04] px-2 py-1.5 flex items-center gap-1.5 min-w-0 ${
                              isSideDock ? `w-full ${isOddLast ? 'col-span-2 justify-center' : ''}` : 'shrink-0'
                            }`}
                          >
                            <span className="font-mono-num text-[9.5px] font-bold text-amber-300 shrink-0">
                              R{idx + 1}
                            </span>
                            <div className="leading-tight min-w-0">
                              <div className="font-display italic font-bold text-[11px] text-white truncate">
                                {c.shortName}
                              </div>
                              <div className="text-[8.5px] text-slate-400 uppercase truncate">
                                {entry.defaultWeather === 'overcast' ? 'Cloud' : entry.defaultWeather} · {config.laps}L
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      data-start-season="true"
                      disabled={transitionPhase !== 'idle'}
                      onClick={onStartChampionship}
                      className={`h-9 px-4 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default whitespace-nowrap ${
                        isSideDock ? 'w-full' : 'shrink-0'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5 shrink-0" />
                      Start Season
                    </button>
                    {!isSideDock && (
                      <div className="hidden lg:flex flex-col justify-center rounded border border-white/12 bg-white/[0.03] px-2.5 py-1 text-[9.5px] leading-tight shrink-0">
                        <span className="uppercase tracking-wider text-amber-300 font-semibold">Engine Goals</span>
                        <span className="font-mono-num text-slate-200 whitespace-nowrap">
                          V10: 1 win · V12: 3 wins
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className={isSideDock ? 'flex flex-col gap-1.5 w-full min-w-0' : 'flex items-center gap-2 flex-1 min-w-0 overflow-x-auto'}>
                      <div className={`rounded border border-amber-300/35 bg-amber-500/10 px-2.5 py-1.5 ${isSideDock ? 'w-full' : 'shrink-0'}`}>
                        <div className="text-[9px] uppercase tracking-wider text-amber-200">
                          {seasonDone
                            ? 'Championship Final'
                            : `Round ${seasonCompletedCount + 1}/${championship.rounds.length}`}
                        </div>
                        <div className="font-display italic font-bold text-xs text-white truncate">
                          {seasonDone
                            ? `Finished P${playerDriverRow?.rank ?? '-'}`
                            : CIRCUITS.find((c) => c.id === championship.rounds[seasonRoundIdx]?.circuitId)?.shortName}
                        </div>
                      </div>

                      <div className={isSideDock ? 'grid grid-cols-2 gap-1.5 w-full' : 'flex items-center gap-2 shrink-0'}>
                        <div className="rounded border border-white/12 bg-white/[0.04] px-2.5 py-1.5 min-w-0">
                          <div className="text-[9px] uppercase tracking-wider text-slate-400">Drivers</div>
                          <div className="font-display italic font-bold text-xs text-white tabular-nums truncate">
                            P{playerDriverRow?.rank ?? '-'} · {playerDriverRow?.points ?? 0} pts
                          </div>
                        </div>

                        <div className={`rounded border border-white/12 bg-white/[0.04] px-2.5 py-1.5 min-w-0 ${isSideDock ? '' : 'hidden sm:block'}`}>
                          <div className="text-[9px] uppercase tracking-wider text-slate-400">Constructors</div>
                          <div className="font-display italic font-bold text-xs text-white tabular-nums truncate">
                            P{playerConstructorRow?.rank ?? '-'} · {playerConstructorRow?.points ?? 0} pts
                          </div>
                        </div>
                      </div>

                      <div className={isSideDock ? 'grid grid-cols-5 gap-1 w-full' : 'hidden lg:flex items-center gap-1 shrink-0'}>
                        {championship.rounds.map((r, idx) => {
                          const c = CIRCUITS.find((ci) => ci.id === r.circuitId) ?? CIRCUITS[0];
                          const isNext = idx === seasonRoundIdx;
                          return (
                            <span
                              key={r.circuitId}
                              title={`R${r.roundNumber} ${c.shortName}`}
                              className={`px-1 py-0.5 rounded font-mono-num text-[9px] font-bold border text-center ${
                                r.completed
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                                  : isNext
                                    ? 'bg-[#e10600]/25 text-white border-[#e10600]'
                                    : 'bg-white/[0.03] text-slate-500 border-white/10'
                              }`}
                            >
                              {c.countryCode}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className={isSideDock ? 'grid grid-cols-2 gap-1.5 w-full' : 'flex items-center gap-1.5 shrink-0'}>
                      <button
                        type="button"
                        data-open-standings="true"
                        onClick={onOpenStandings}
                        className="h-9 px-3 rounded border border-white/25 bg-white/[0.08] hover:bg-white/[0.16] text-white font-display font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        Standings
                      </button>
                      {!seasonDone && seasonRoundIdx >= 0 ? (
                        <button
                          type="button"
                          data-race-next-round="true"
                          disabled={transitionPhase !== 'idle'}
                          onClick={() => onRaceChampionshipRound(seasonRoundIdx)}
                          className="h-9 px-3 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default shadow-[0_4px_14px_rgba(225,6,0,0.4)] whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-white shrink-0" />
                          Race R{seasonRoundIdx + 1}
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-start-new-season="true"
                          disabled={transitionPhase !== 'idle'}
                          onClick={onStartChampionship}
                          className="h-9 px-3 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default whitespace-nowrap"
                        >
                          <Flag className="w-3.5 h-3.5 shrink-0" />
                          New Season
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === 'track' && (
              <div className={`flex ${isSideDock ? 'flex-col gap-2 w-full min-w-0' : 'flex-col md:flex-row md:items-center gap-2.5 md:gap-4'}`}>
                {isSideDock && (
                  <div className="flex items-center gap-1.5 pb-1.5 border-b border-white/10 w-full">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 shrink-0 mr-1">
                      Laps
                    </span>
                    <div className="grid grid-cols-4 gap-1 flex-1">
                      {LAP_OPTIONS.map((laps) => (
                        <button
                          key={laps}
                          type="button"
                          onClick={() => onChange({ laps })}
                          className={`h-7 rounded border font-mono-num text-xs font-bold cursor-pointer ${
                            config.laps === laps
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                          }`}
                        >
                          {laps}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2 flex-1 min-w-0">
                  <div
                    className={`grid ${
                      isSideDock ? 'grid-cols-1 gap-1.5 w-full' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5 sm:gap-2 w-full'
                    } min-w-0`}
                  >
                    {CIRCUITS.filter((c) => !isNurburgringId(c.id) || c.id === 'nurburgring_gp').map((c) => {
                      const isNurbTile = c.id === 'nurburgring_gp';
                      const nurbActive = isNurburgringId(config.circuitId);
                      const selected = isNurbTile ? nurbActive : c.id === config.circuitId;
                      const previewCircuit =
                        isNurbTile && nurbActive
                          ? CIRCUITS.find((ci) => ci.id === config.circuitId) ?? c
                          : c;
                      const rec = records[previewCircuit.id];
                      const svgPath = buildCircuitSvgPath(previewCircuit);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          data-track-card={isNurbTile ? 'nurburgring' : c.id}
                          onClick={() => {
                            if (isNurbTile) {
                              if (!nurbActive) {
                                onChange({ circuitId: 'nurburgring_gp', laps: c.defaultLaps });
                              }
                            } else {
                              onChange({ circuitId: c.id as CircuitId, laps: c.defaultLaps });
                            }
                          }}
                          className={`w-full min-w-0 rounded-lg border-2 px-1.5 sm:px-2 py-1 sm:py-1.5 flex items-center justify-between gap-1.5 sm:gap-2 text-left cursor-pointer transition-all ${
                            selected
                              ? 'bg-orange-500/15 border-orange-400 shadow-[0_0_12px_rgba(251,146,60,0.28)]'
                              : 'bg-white/[0.04] border-white/15 hover:bg-white/[0.08] hover:border-white/35'
                          }`}
                        >
                          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                            <div className="flex items-center gap-1 min-w-0">
                              <span
                                className={`font-mono-num text-[7.5px] sm:text-[8px] font-bold px-1 py-[1px] rounded-[2px] shrink-0 ${
                                  selected ? 'bg-orange-500/30 text-orange-100' : 'bg-white/12 text-slate-100'
                                }`}
                              >
                                {c.countryCode}
                              </span>
                              <span className="font-display italic font-bold text-[10.5px] sm:text-[11px] text-white truncate">
                                {isNurbTile ? 'Nürburgring' : c.shortName}
                              </span>
                            </div>
                            <div className="text-[8.5px] sm:text-[9px] text-slate-300 font-mono-num leading-tight truncate">
                              {isNurbTile
                                ? nurbActive
                                  ? `${previewCircuit.lengthLabel} · ${previewCircuit.corners}T`
                                  : '7 Layouts'
                                : `${c.lengthLabel} · ${c.corners}T`}
                            </div>
                            {rec && (
                              <div className={`text-[8.5px] font-mono-num font-semibold leading-tight ${selected ? 'text-orange-200' : 'text-amber-300/95'}`}>
                                {formatLapTime(rec.bestLapMs)}
                              </div>
                            )}
                          </div>
                          <div
                            className={`shrink-0 rounded-md p-0.5 sm:p-1 flex items-center justify-center ${
                              selected ? 'bg-black/50 border border-orange-400/50' : 'bg-black/35 border border-white/10'
                            }`}
                          >
                            <svg
                              viewBox="0 0 100 100"
                              className={isSideDock ? 'w-11 h-10 shrink-0' : 'w-10 h-9 sm:w-12 sm:h-11 shrink-0'}
                            >
                              <path
                                d={svgPath}
                                fill="none"
                                stroke="rgba(0,0,0,0.92)"
                                strokeWidth="14"
                                strokeLinejoin="round"
                                strokeLinecap="round"
                              />
                              <path
                                d={svgPath}
                                fill="none"
                                stroke={selected ? '#fb923c' : '#f8fafc'}
                                strokeWidth="7.5"
                                strokeLinejoin="round"
                                strokeLinecap="round"
                              />
                            </svg>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {isNurburgringId(config.circuitId) && (
                    <div className="rounded-lg bg-slate-950/45 border border-white/10 p-1.5 sm:p-2 flex flex-col gap-1.5 sm:gap-2">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="font-display italic font-bold text-[9.5px] sm:text-[10px] uppercase tracking-[0.14em] text-orange-300">
                          Nürburgring Layouts · 7
                        </span>
                        <span className="font-mono-num text-[8.5px] sm:text-[9px] text-slate-300/85 uppercase">
                          Eifel · Germany
                        </span>
                      </div>
                      <div
                        className={`grid ${
                          isSideDock
                            ? 'grid-cols-1 gap-1.5'
                            : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5 sm:gap-2'
                        }`}
                      >
                        {NURBURGRING_LAYOUT_META.map((meta, idx) => {
                          const lc = CIRCUITS.find((ci) => ci.id === meta.id);
                          if (!lc) return null;
                          const isLayoutSelected = config.circuitId === meta.id;
                          const lrec = records[meta.id];
                          const isOddLastPortrait = !isSideDock && idx === NURBURGRING_LAYOUT_META.length - 1;
                          const layoutSvgPath = buildCircuitSvgPath(lc);
                          return (
                            <button
                              key={meta.id}
                              type="button"
                              data-nurb-layout={meta.id}
                              onClick={() => onChange({ circuitId: lc.id as CircuitId, laps: lc.defaultLaps })}
                              className={`min-w-0 rounded-lg border-2 px-1.5 sm:px-2 py-1 sm:py-1.5 flex ${
                                isOddLastPortrait ? 'col-span-2 sm:col-span-1' : ''
                              } ${
                                isSideDock
                                  ? 'flex-row items-center justify-between gap-2'
                                  : isOddLastPortrait
                                  ? 'flex-row sm:flex-col items-center justify-between sm:items-stretch gap-2 sm:gap-1'
                                  : 'flex-row lg:flex-col items-center justify-between lg:items-stretch gap-1.5 lg:gap-1'
                              } text-left cursor-pointer transition-all ${
                                isLayoutSelected
                                  ? 'bg-orange-500/18 text-white border-orange-400 shadow-[0_0_12px_rgba(251,146,60,0.28)]'
                                  : 'bg-slate-900/70 text-slate-100 border-white/15 hover:border-white/40 hover:bg-white/[0.08]'
                              }`}
                            >
                              <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-display italic font-bold text-[10px] sm:text-[10.5px] leading-tight truncate">
                                    {meta.tabLabel}
                                  </span>
                                  {isSideDock && (
                                    <span className={`font-mono-num text-[7.5px] uppercase px-1 rounded shrink-0 ${isLayoutSelected ? 'bg-orange-500/35 text-orange-100' : 'bg-white/10 text-amber-300'}`}>
                                      {meta.tag}
                                    </span>
                                  )}
                                </div>
                                <div className={`font-mono-num text-[8px] sm:text-[8.5px] leading-tight truncate ${isLayoutSelected ? 'text-orange-100/95' : 'text-slate-300'}`}>
                                  {lc.lengthLabel} · {lc.corners}T
                                </div>
                                {lrec && (
                                  <div className={`font-mono-num text-[8.5px] font-semibold leading-tight ${isLayoutSelected ? 'text-orange-200' : 'text-amber-300/95'}`}>
                                    {formatLapTime(lrec.bestLapMs)}
                                  </div>
                                )}
                                {!isSideDock && (
                                  <div className="mt-0.5 flex items-center">
                                    <span className={`font-mono-num text-[7px] sm:text-[7.5px] uppercase px-1 py-[1px] rounded ${isLayoutSelected ? 'bg-orange-500/35 text-orange-100' : 'bg-white/10 text-amber-300'}`}>
                                      {meta.tag}
                                    </span>
                                  </div>
                                )}
                              </div>
                              <div
                                className={`shrink-0 rounded-md p-0.5 sm:p-1 flex items-center justify-center ${
                                  isSideDock ? '' : 'lg:w-full lg:py-1'
                                } ${
                                  isLayoutSelected ? 'bg-black/50 border border-orange-400/50' : 'bg-black/35 border border-white/10'
                                }`}
                              >
                                <svg
                                  viewBox="0 0 100 100"
                                  className={isSideDock ? 'w-11 h-10 shrink-0' : 'w-10 h-9 lg:w-12 lg:h-11 shrink-0'}
                                >
                                  <path
                                    d={layoutSvgPath}
                                    fill="none"
                                    stroke="rgba(0,0,0,0.92)"
                                    strokeWidth="13"
                                    strokeLinejoin="round"
                                    strokeLinecap="round"
                                  />
                                  <path
                                    d={layoutSvgPath}
                                    fill="none"
                                    stroke={isLayoutSelected ? '#fb923c' : '#f1f5f9'}
                                    strokeWidth="7"
                                    strokeLinejoin="round"
                                    strokeLinecap="round"
                                  />
                                </svg>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {!isSideDock && (
                  <div className="flex md:flex-col items-center justify-center gap-1.5 shrink-0 md:pl-3 md:border-l md:border-white/10">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                      Laps
                    </span>
                    <div className="flex md:grid md:grid-cols-2 items-center gap-1">
                      {LAP_OPTIONS.map((laps) => (
                        <button
                          key={laps}
                          type="button"
                          onClick={() => onChange({ laps })}
                          className={`w-9 h-8 rounded border font-mono-num text-xs font-bold cursor-pointer ${
                            config.laps === laps
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                          }`}
                        >
                          {laps}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'setup' && (
              <div className={`grid ${isSideDock ? 'grid-cols-1 gap-2' : 'grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4'}`}>
                <div className="flex items-center justify-between sm:justify-start gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 w-16">
                    Weather
                  </span>
                  <div className="grid grid-cols-4 gap-1 flex-1">
                    {(['dry', 'overcast', 'wet'] as WeatherMode[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onChange({ weather: w, dynamicWeather: false })}
                        className={`py-1.5 text-[11px] font-semibold rounded border cursor-pointer ${
                          !config.dynamicWeather && config.weather === w
                            ? 'bg-white text-slate-950 border-white'
                            : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {w === 'dry' ? 'Dry' : w === 'overcast' ? 'Cloud' : 'Wet'}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => onChange({ dynamicWeather: true })}
                      className={`py-1.5 text-[11px] font-semibold rounded border cursor-pointer ${
                        config.dynamicWeather
                          ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                          : 'bg-white/[0.04] text-cyan-200 border-cyan-400/25 hover:border-cyan-300/60'
                      }`}
                    >
                      Dyn
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 w-16">
                    AI Level
                  </span>
                  <div className="grid grid-cols-3 gap-1 flex-1">
                    {(['rookie', 'pro', 'alien'] as DifficultyMode[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onChange({ difficulty: d })}
                        className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                          config.difficulty === d
                            ? 'bg-white text-slate-950 border-white'
                            : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {d === 'rookie' ? 'Rookie' : d === 'pro' ? 'Pro' : 'Alien'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 w-16">
                    Assists
                  </span>
                  <div className="grid grid-cols-2 gap-1 flex-1">
                    {(['standard', 'pro'] as AssistMode[]).map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => onChange({ assists: a })}
                        className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                          config.assists === a
                            ? 'bg-white text-slate-950 border-white'
                            : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {a === 'standard' ? 'Standard' : 'Pro Off'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={`flex flex-col gap-1.5 ${isSideDock ? '' : 'sm:col-span-3'}`}>
                  <div className={`flex items-center justify-between sm:justify-start gap-2 ${isSideDock ? 'flex-wrap' : ''}`}>
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 w-16">
                      Day Mode
                    </span>
                    <div className={`grid grid-cols-5 gap-1 ${isSideDock ? 'w-full' : 'flex-1 max-w-md'}`}>
                      {TIME_OF_DAY_OPTIONS.map((opt) => {
                        const activeCircuit = CIRCUITS.find((c) => c.id === config.circuitId);
                        const effTod = resolveEffectiveTimeOfDay(
                          config.timeOfDay,
                          activeCircuit?.biome.isNight,
                          config.story?.atmosphere
                        );
                        const active = effTod === opt.id;
                        const activeCls =
                          opt.id === 'sunrise' || opt.id === 'sunset'
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : opt.id === 'night'
                              ? 'bg-indigo-500 text-white border-indigo-400'
                              : 'bg-white text-slate-950 border-white';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-tod-option={opt.id}
                            onClick={() => onChange({ timeOfDay: opt.id })}
                            className={`py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                              active
                                ? activeCls
                                : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="hidden sm:flex items-center gap-1.5 ml-auto">
                      <button
                        type="button"
                        data-setup-racing-line="true"
                        onClick={() => onChange({ racingLine: config.racingLine === false ? true : false })}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer ${
                          config.racingLine !== false
                            ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/60'
                            : 'bg-white/[0.04] text-slate-400 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {config.racingLine !== false ? 'Line ON' : 'Line OFF'}
                      </button>
                      <button
                        type="button"
                        data-setup-safety-car="true"
                        onClick={() => onChange({ safetyCarEnabled: config.safetyCarEnabled === false ? true : false })}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer ${
                          config.safetyCarEnabled !== false
                            ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                            : 'bg-white/[0.04] text-slate-400 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {config.safetyCarEnabled !== false ? 'SC/VSC ON' : 'SC/VSC OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onChange({ ghostEnabled: config.ghostEnabled === false ? true : false })}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer ${
                          config.ghostEnabled !== false
                            ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                            : 'bg-white/[0.04] text-slate-400 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {config.ghostEnabled !== false ? 'Ghost ON' : 'Ghost OFF'}
                      </button>
                    </div>
                  </div>
                  {(() => {
                    const activeCircuit = CIRCUITS.find((c) => c.id === config.circuitId);
                    const effTod = resolveEffectiveTimeOfDay(
                      config.timeOfDay,
                      activeCircuit?.biome.isNight,
                      config.story?.atmosphere
                    );
                    const perf = getTimeOfDayPerformance(effTod);
                    const trackC = getEffectiveTrackTempC(effTod, config.weather);
                    const gripColor =
                      perf.gripMult > 1.005
                        ? 'text-emerald-300'
                        : perf.gripMult < 0.995
                          ? 'text-sky-300'
                          : 'text-slate-200';
                    const powerColor =
                      perf.powerMult > 1.005
                        ? 'text-emerald-300'
                        : perf.powerMult < 0.995
                          ? 'text-amber-300'
                          : 'text-slate-200';
                    const wearColor =
                      perf.wearMult < 0.995
                        ? 'text-emerald-300'
                        : perf.wearMult > 1.005
                          ? 'text-rose-300'
                          : 'text-slate-200';
                    return (
                      <div
                        data-tod-perf-strip="true"
                        className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10.5px] ${
                          isSideDock ? '' : 'sm:ml-[72px] w-fit max-w-full'
                        }`}
                      >
                        <span className="font-mono-num font-bold text-white whitespace-nowrap">
                          {trackC}°C Track
                        </span>
                        <span className={`font-semibold whitespace-nowrap ${gripColor}`}>
                          Grip {formatPerfDelta(perf.gripMult)}
                        </span>
                        <span className={`font-semibold whitespace-nowrap ${powerColor}`}>
                          Power {formatPerfDelta(perf.powerMult)}
                        </span>
                        <span className={`font-semibold whitespace-nowrap ${wearColor}`}>
                          Wear {formatPerfDelta(perf.wearMult)}
                        </span>
                        <span className="hidden sm:inline text-slate-400 text-[10px] whitespace-nowrap">
                          {perf.summary}
                        </span>
                      </div>
                    );
                  })()}
                </div>

                <div className="grid sm:hidden grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => onChange({ racingLine: config.racingLine === false ? true : false })}
                    className={`px-2 py-1 text-[10.5px] font-semibold rounded border cursor-pointer ${
                      config.racingLine !== false
                        ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/60'
                        : 'bg-white/[0.04] text-slate-400 border-white/15 hover:border-white/35'
                    }`}
                  >
                    {config.racingLine !== false ? 'Line ON' : 'Line OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ safetyCarEnabled: config.safetyCarEnabled === false ? true : false })}
                    className={`px-2 py-1 text-[10.5px] font-semibold rounded border cursor-pointer ${
                      config.safetyCarEnabled !== false
                        ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                        : 'bg-white/[0.04] text-slate-400 border-white/15 hover:border-white/35'
                    }`}
                  >
                    {config.safetyCarEnabled !== false ? 'SC ON' : 'SC OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ ghostEnabled: config.ghostEnabled === false ? true : false })}
                    className={`px-2 py-1 text-[10.5px] font-semibold rounded border cursor-pointer ${
                      config.ghostEnabled !== false
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                        : 'bg-white/[0.04] text-slate-400 border-white/15 hover:border-white/35'
                    }`}
                  >
                    {config.ghostEnabled !== false ? 'Ghost ON' : 'Ghost OFF'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'records' && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRecordsView('global')}
                    className={`px-3 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                      recordsView === 'global'
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                        : 'bg-white/[0.04] text-slate-300 border-white/15 hover:border-white/35'
                    }`}
                  >
                    Global Top 25
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecordsView('personal')}
                    className={`px-3 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                      recordsView === 'personal'
                        ? 'bg-white text-slate-950 border-white'
                        : 'bg-white/[0.04] text-slate-300 border-white/15 hover:border-white/35'
                    }`}
                  >
                    My Best Laps
                  </button>
                </div>

                {recordsView === 'global' ? (
                  <LeaderboardPanel
                    initialCircuitId={config.circuitId}
                    currentUid={accountUid}
                    onSelectCircuit={(cid) => onChange({ circuitId: cid })}
                    compact
                  />
                ) : (
                  <div className={`grid ${isSideDock ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'} gap-1.5 w-full`}>
                    {CIRCUITS.map((c) => {
                      const rec = records[c.id];
                      const recTeam = rec ? TEAMS.find((t) => t.id === rec.teamId) : null;
                      return (
                        <div
                          key={c.id}
                          className="rounded border border-white/12 bg-white/[0.03] px-2.5 py-1.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-display font-bold text-xs text-white truncate">{c.shortName}</div>
                            <div
                              className={`font-mono-num text-[11px] font-semibold ${
                                rec ? 'text-emerald-300' : 'text-slate-500'
                              }`}
                            >
                              {rec ? formatLapTime(rec.bestLapMs) : 'No record'}
                            </div>
                            {rec && recTeam && (
                              <div className="text-[9px] text-slate-400 truncate">
                                {recTeam.code} · {rec.weather}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={transitionPhase !== 'idle'}
                            onClick={() => {
                              onStartMode('timetrial', {
                                circuitId: c.id as CircuitId,
                                laps: c.defaultLaps,
                                mode: 'timetrial',
                              });
                            }}
                            className="px-2 py-1 rounded border border-white/20 bg-white/[0.06] hover:bg-[#e10600] hover:border-[#e10600] text-[9.5px] font-display font-bold uppercase text-white cursor-pointer disabled:cursor-default shrink-0"
                          >
                            Run
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'controls' && (
              <div className={`flex flex-col ${isSideDock ? 'gap-2 w-full' : 'sm:flex-row sm:items-center justify-between gap-2.5'}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-200">
                  <span>
                    <strong className="text-amber-300 font-mono-num">WASD / Arrows</strong> Drive
                  </span>
                  <span>
                    <strong className="text-amber-300 font-mono-num">Space</strong> DRS
                  </span>
                  <span>
                    <strong className="text-amber-300 font-mono-num">Shift</strong> ERS
                  </span>
                  <span>
                    <strong className="text-cyan-300 font-mono-num">G</strong> Ghost
                  </span>
                  <span>
                    <strong className="text-amber-300 font-mono-num">B</strong> Pit Strategy
                  </span>
                  <span>
                    <strong className="text-amber-300 font-mono-num">C</strong> Camera
                  </span>
                  <span>
                    <strong className="text-amber-300 font-mono-num">R</strong> Reset
                  </span>
                  <span>
                    <strong className="text-amber-300 font-mono-num">Esc</strong> Pause
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                    Steer
                  </span>
                  {(['pads', 'slider'] as SteerMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSteerMode(m)}
                      className={`px-2.5 py-1 rounded border text-[11px] font-display font-bold uppercase cursor-pointer ${
                        steerMode === m
                          ? 'bg-white text-slate-950 border-white'
                          : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                      }`}
                    >
                      {m === 'pads' ? 'Pads' : 'Slider'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'settings' && (() => {
              const activeGi = config.graphicIntensity ?? DEFAULT_GRAPHIC_INTENSITY;
              const giProfile = getGraphicIntensityProfile(activeGi);
              return (
              <div className={`grid ${isSideDock ? 'grid-cols-1 gap-2' : 'grid-cols-1 sm:grid-cols-3 gap-2.5'}`}>
                <div
                  className={`${isSideDock ? '' : 'sm:col-span-3'} flex ${
                    isSideDock ? 'flex-col gap-2' : 'flex-col sm:flex-row sm:items-center sm:justify-between gap-2'
                  } rounded border border-white/15 bg-white/[0.04] px-3 py-2`}
                >
                  <div className="min-w-0 leading-tight">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400">
                        Graphic Intensity
                      </span>
                      <span className="font-display font-bold text-[11px] uppercase tracking-wider text-amber-300">
                        {giProfile.code} · {giProfile.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300/90 mt-0.5 truncate">
                      {giProfile.summary}
                    </div>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Graphic Intensity"
                    className="grid grid-cols-5 gap-1 shrink-0"
                  >
                    {GRAPHIC_INTENSITY_LIST.map((preset) => {
                      const active = activeGi === preset.level;
                      return (
                        <button
                          key={preset.code}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-gi-option={preset.code}
                          onClick={() => onChange({ graphicIntensity: preset.level })}
                          title={`${preset.code} · ${preset.label} — ${preset.summary}`}
                          className={`h-8 min-w-[46px] px-2 rounded border font-display font-bold text-[11px] tracking-wider uppercase cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#e10600] border-[#ff3b30] text-white'
                              : 'bg-white/[0.05] border-white/15 text-slate-300 hover:border-white/40 hover:text-white'
                          }`}
                        >
                          {preset.code}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 rounded border border-white/12 bg-white/[0.03] px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="w-4 h-4 text-slate-300 shrink-0" />
                    <div className="min-w-0 leading-tight">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">Account</div>
                      <div className="text-xs font-semibold text-white truncate">
                        {accountSignedIn ? accountUsername || 'Signed In' : 'Not signed in'}
                      </div>
                    </div>
                  </div>
                  {onOpenAccount && (
                    <button
                      type="button"
                      data-settings-account="true"
                      onClick={onOpenAccount}
                      className="h-7 px-2.5 rounded border border-white/20 bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-display font-bold uppercase tracking-wider text-white whitespace-nowrap cursor-pointer shrink-0"
                    >
                      {accountSignedIn ? 'Manage' : 'Sign In'}
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 rounded border border-white/12 bg-white/[0.03] px-3 py-2">
                  <div className="min-w-0 leading-tight">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Race Display</div>
                    <div className="text-xs font-semibold text-white">Ghost Car & Telemetry</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChange({ ghostEnabled: config.ghostEnabled === false ? true : false })}
                    className={`h-7 px-2.5 rounded border text-[11px] font-semibold whitespace-nowrap cursor-pointer shrink-0 ${
                      config.ghostEnabled !== false
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                        : 'bg-white/[0.04] text-slate-300 border-white/15 hover:border-white/35'
                    }`}
                  >
                    {config.ghostEnabled !== false ? 'Ghost On' : 'Ghost Off'}
                  </button>
                </div>

                <PWAInstallButton />

                <div className={`${isSideDock ? '' : 'sm:col-span-3'}`}>
                  <AudioSettingsPanel
                    settings={effectiveAudioSettings}
                    unlocks={effectiveEngineUnlocks}
                    sfxMuted={sfxMuted}
                    musicMuted={musicMuted}
                    compact={isSideDock}
                    onChange={(partial) => onChangeAudioSettings?.(partial)}
                    onToggleMute={onToggleMute}
                    onToggleMusic={onToggleMusic}
                    onPreviewRev={onPreviewAudioRev}
                    onReset={onResetAudioSettings}
                  />
                </div>
              </div>
              );
            })()}
          </div>
        </div>
        </div>
      </div>
    </div>
      )}
    </>
  );
};
