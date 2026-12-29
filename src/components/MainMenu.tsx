import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Flag,
  Gamepad2,
  Map,
  Music,
  Paintbrush,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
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
import { resolveEffectiveTimeOfDay, TIME_OF_DAY_OPTIONS } from '../game/timeOfDay';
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
  hasCustomLivery,
  LIVERY_SWATCHES,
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

type GarageTab = 'livery' | 'story' | 'season' | 'track' | 'setup' | 'records' | 'controls';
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
  const scale = 76 / Math.max(spanX, spanZ);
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
}) => {
  const [tab, setTab] = useState<GarageTab>('livery');
  const [recordsView, setRecordsView] = useState<'personal' | 'global'>('global');
  const [paintOpen, setPaintOpen] = useState(false);
  const [paintChannel, setPaintChannel] = useState<LiveryChannel>('primary');
  const [steerMode, setSteerMode] = useState<SteerMode>(() => (typeof window !== 'undefined' ? readSteerMode() : 'pads'));
  const [garagePreset, setGaragePreset] = useState<'hero' | 'front' | 'side' | 'rear' | 'top'>('hero');
  const [autoSpin, setAutoSpin] = useState(false);
  const [isSideDock, setIsSideDock] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth > window.innerHeight && window.innerHeight <= 520 : false
  );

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
      if (e.key === 'Escape' && titleView === 'garage' && transitionPhase === 'idle') {
        e.preventDefault();
        onSetTitleView('menu');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [titleView, transitionPhase, onSetTitleView]);

  const handleSelectCameraPreset = (preset: 'hero' | 'front' | 'side' | 'rear' | 'top') => {
    setGaragePreset(preset);
    onGarageCameraPreset?.(preset);
  };

  const handleToggleSpin = () => {
    setAutoSpin((prev) => {
      const next = !prev;
      onToggleGarageAutoSpin?.(next);
      return next;
    });
  };

  const handleSteerMode = (mode: SteerMode) => {
    setSteerMode(mode);
    try {
      window.localStorage.setItem(STEER_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const isStoryGaragePreview = titleView === 'garage' && tab === 'story';
  const activeCircuit = CIRCUITS.find((c) => c.id === config.circuitId) ?? CIRCUITS[0];
  const baseTeam =
    (isStoryGaragePreview ? TEAMS.find((t) => t.id === 'valkyrie') : TEAMS.find((t) => t.id === config.teamId)) ??
    TEAMS[0];
  const activeTeam = isStoryGaragePreview
    ? baseTeam
    : resolveTeamLivery(baseTeam, customLiveries[baseTeam.id]);
  const isTeamCustomized = !isStoryGaragePreview && hasCustomLivery(baseTeam, customLiveries[baseTeam.id]);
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
    { id: 'livery', label: 'Livery', icon: Palette },
    { id: 'story', label: 'Story', icon: BookOpen },
    { id: 'season', label: 'Season', icon: Flag },
    { id: 'track', label: 'Track', icon: Map },
    { id: 'setup', label: 'Setup', icon: SlidersHorizontal },
    { id: 'records', label: 'Records', icon: Trophy },
    { id: 'controls', label: 'Controls', icon: Gamepad2 },
  ];

  return (
    <>
      {titleView === 'menu' ? (
        /* =====================================================================
           VIEW 1: CINEMATIC SUNSET MAIN MENU — Single "ENTER GARAGE" Action Bar
           ===================================================================== */
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between overflow-hidden">
        {/* Warm golden sunset vignette framing obsidian APEX CORSA mark */}
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            opacity: transitionPhase === 'to-garage-out' ? 0.35 : 1,
            background:
              'radial-gradient(ellipse 72% 72% at 24% 38%, rgba(255, 206, 102, 0.48) 0%, rgba(242, 128, 36, 0.14) 50%, rgba(28, 10, 6, 0.36) 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-24 pointer-events-none"
          style={{
            background: 'linear-gradient(0deg, rgba(18, 7, 4, 0.68) 0%, rgba(18, 7, 4, 0) 100%)',
          }}
        />

        {/* Top-right subtle audio controls */}
        <div
          className={`relative z-10 flex items-start justify-end gap-1.5 w-full transition-opacity duration-250 ${audioOpacity}`}
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingRight: 'max(1rem, env(safe-area-inset-right))',
          }}
        >
          {onOpenAccount && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenAccount();
              }}
              aria-label={accountSignedIn ? `Account: ${accountUsername}` : 'Sign in'}
              className="pointer-events-auto h-8 px-2.5 rounded border border-amber-200/25 flex items-center gap-1.5 text-[11px] font-semibold text-amber-50 hover:border-amber-200/60 cursor-pointer max-w-[140px]"
              style={{ backgroundColor: 'rgba(30, 13, 8, 0.62)' }}
            >
              {accountSignedIn ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="truncate">{accountUsername}</span>
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMusic();
            }}
            title={musicMuted ? 'Enable music' : 'Mute music'}
            aria-label={musicMuted ? 'Play background music' : 'Mute background music'}
            className="pointer-events-auto h-8 px-2.5 rounded border border-amber-200/25 flex items-center gap-1.5 text-[11px] font-semibold text-amber-50 hover:border-amber-200/60 cursor-pointer"
            style={{ backgroundColor: 'rgba(30, 13, 8, 0.62)' }}
          >
            <Music className={`w-3.5 h-3.5 ${musicMuted || sfxMuted ? 'text-amber-100/40' : 'text-amber-300'}`} />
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
            className="pointer-events-auto w-8 h-8 rounded border border-amber-200/25 flex items-center justify-center text-amber-50 hover:border-amber-200/60 cursor-pointer"
            style={{ backgroundColor: 'rgba(30, 13, 8, 0.62)' }}
          >
            {sfxMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Iconic Obsidian APEX CORSA Speedmark floating in sunset glow */}
        <div className="relative z-10 flex-1 flex items-start sm:items-center justify-center sm:justify-start px-5 sm:px-[6%] lg:px-[8%] pt-2 sm:pt-0 pb-10 sm:pb-16">
          <svg
            viewBox="0 0 600 154"
            className={`w-[300px] sm:w-[415px] md:w-[505px] lg:w-[555px] [@media(max-height:520px)]:w-[305px] h-auto drop-shadow-[0_2px_22px_rgba(255,196,88,0.55)] select-none ${logoAnim}`}
            aria-label="Apex Corsa Grand Prix"
            role="img"
          >
            <path d="M16 80 L64 16 L106 16 L58 80 Z" fill="#0d0908" />
            <path d="M70 80 L103 34 L130 34 L97 80 Z" fill="#0d0908" />
            <text
              x="130"
              y="80"
              fill="#0d0908"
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
              fill="#0d0908"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontStyle="italic"
              fontSize="74"
              letterSpacing="3"
            >
              CORSA
            </text>
            <rect x="18" y="95" width="562" height="4" fill="#0d0908" />
            <text
              x="299"
              y="133"
              textAnchor="middle"
              fill="#0d0908"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontSize="29"
              letterSpacing="14"
            >
              GRAND PRIX
            </text>
          </svg>
        </div>

        {/* Single Cinematic Full-Width Sunset Strip with "ENTER GARAGE" */}
        <div
          className={`relative z-10 w-full pointer-events-auto ${barAnim}`}
          style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            data-enter-garage="true"
            disabled={transitionPhase !== 'idle'}
            onClick={() => onSetTitleView('garage')}
            className="group w-full h-[58px] sm:h-[56px] [@media(max-height:520px)]:h-[48px] border-y border-amber-100/35 hover:border-white/70 flex items-center justify-center gap-3 cursor-pointer disabled:cursor-default transition-all shadow-[0_-6px_30px_rgba(0,0,0,0.4)]"
            style={{
              background:
                'linear-gradient(90deg, rgba(64,26,15,0.88) 0%, rgba(168,84,26,0.82) 40%, rgba(206,118,34,0.78) 65%, rgba(72,30,14,0.88) 100%)',
            }}
          >
            <Play className="w-4 h-4 fill-white text-white group-hover:scale-110 transition-transform" />
            <span className="font-display italic font-bold text-lg sm:text-[19px] [@media(max-height:520px)]:text-base tracking-[0.16em] text-white uppercase border-b-2 border-white/85 pb-[1px]">
              Enter Garage
            </span>
            <ChevronRight className="w-5 h-5 text-amber-100 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>

        </div>
      ) : (
        /* =====================================================================
           VIEW 2: 3D WAREHOUSE GARAGE SHOWROOM — Live Turntable Car + Bottom Options
           ===================================================================== */
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between overflow-hidden">
      {/* TOP BAR inside Warehouse: Back to Menu | Car Badge | Audio */}
      <div
        className={`relative z-10 flex items-center justify-between gap-2 px-3 sm:px-5 w-full transition-opacity duration-300 ${garageLaunching ? 'opacity-0 pointer-events-none' : 'opacity-100'} ${topBarAnim}`}
        style={{
          paddingTop: 'max(0.65rem, env(safe-area-inset-top))',
          paddingRight: isSideDock ? 'calc(min(332px, 44vw) + 0.75rem)' : 'max(0.75rem, env(safe-area-inset-right))',
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            disabled={transitionPhase !== 'idle'}
            onClick={() => onSetTitleView('menu')}
            className="pointer-events-auto h-8 px-2.5 rounded border border-white/20 hover:border-white/50 flex items-center gap-1 text-xs font-display font-bold uppercase tracking-wider text-white cursor-pointer disabled:cursor-default shrink-0"
            style={{ backgroundColor: 'rgba(12, 16, 23, 0.85)' }}
          >
            <ChevronLeft className="w-4 h-4" />
            Menu
          </button>

          <div
            className="flex items-center gap-2 min-w-0 px-2.5 py-1 rounded border border-white/15"
            style={{ backgroundColor: 'rgba(12, 16, 23, 0.80)' }}
          >
            <TeamLogo
              teamId={activeTeam.id}
              onDark
              className={
                activeTeam.id === 'volt'
                  ? 'w-7 h-5 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                  : 'w-6 h-6 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
              }
            />
            <div className="min-w-0 leading-tight">
              <div className="font-display italic font-bold text-xs sm:text-sm text-white tracking-wider truncate">
                {activeTeam.name}
              </div>
              <div className="hidden sm:block text-[10px] text-slate-300 tracking-wide">
                {activeCircuit.shortName} · {config.laps} Laps · {activeCompound.label}
              </div>
            </div>
          </div>

          {championship && (
            <button
              type="button"
              onClick={onOpenStandings}
              className="pointer-events-auto hidden md:flex items-center gap-1.5 h-8 px-2.5 rounded border border-amber-300/35 hover:border-amber-300/75 text-[10.5px] font-display font-bold uppercase tracking-wider text-amber-200 cursor-pointer shrink-0"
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
          {onOpenAccount && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenAccount();
              }}
              aria-label={accountSignedIn ? `Account: ${accountUsername}` : 'Sign in'}
              className="h-8 px-2.5 rounded border border-white/20 flex items-center gap-1.5 text-[11px] font-semibold text-slate-100 hover:border-white/45 cursor-pointer max-w-[140px]"
              style={{ backgroundColor: 'rgba(12, 16, 23, 0.85)' }}
            >
              {accountSignedIn ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="truncate">{accountUsername}</span>
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  <span className="hidden sm:inline">Sign In</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMusic();
            }}
            aria-label={musicMuted ? 'Play background music' : 'Mute background music'}
            className="h-8 px-2.5 rounded border border-white/20 flex items-center gap-1.5 text-[11px] font-semibold text-slate-100 hover:border-white/45 cursor-pointer"
            style={{ backgroundColor: 'rgba(12, 16, 23, 0.85)' }}
          >
            <Music className={`w-3.5 h-3.5 ${musicMuted || sfxMuted ? 'text-slate-500' : 'text-emerald-400'}`} />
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
            style={{ backgroundColor: 'rgba(12, 16, 23, 0.85)' }}
          >
            {sfxMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Camera Orbit Bar + Studio Options Dock (right-side drawer in landscape; bottom dock otherwise) */}
      <div
        className={`relative z-10 w-full flex flex-col transition-opacity duration-300 ${
          garageLaunching ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div
          className={`flex items-center justify-between gap-2 px-3 sm:px-5 pb-2 pointer-events-none ${dockAnim}`}
          style={isSideDock ? { paddingRight: 'calc(min(332px, 44vw) + 0.75rem)' } : undefined}
        >
          <div
            className="hidden sm:flex [@media(max-height:520px)]:hidden items-center gap-1.5 px-2.5 py-1 rounded border border-white/12 text-[10px] font-display font-semibold uppercase tracking-[0.14em] text-slate-300/90"
            style={{ backgroundColor: 'rgba(10, 14, 21, 0.72)' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/90" />
            Drag to orbit · Scroll to zoom
          </div>

          <div
            className={`pointer-events-auto flex items-center gap-1 p-1 rounded border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${
              isSideDock ? 'mr-auto' : 'ml-auto'
            }`}
            style={{ backgroundColor: 'rgba(10, 14, 21, 0.80)' }}
          >
            {(['hero', 'front', 'side', 'rear', 'top'] as const).map((preset) => {
              const active = garagePreset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  data-garage-preset={preset}
                  onClick={() => handleSelectCameraPreset(preset)}
                  className={`h-6 px-2 rounded-[3px] text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                    active
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
            <span className="w-px h-4 bg-white/15 mx-0.5" />
            <button
              type="button"
              data-garage-autospin="true"
              aria-pressed={autoSpin}
              title={autoSpin ? 'Stop turntable spin' : 'Auto-spin turntable'}
              onClick={handleToggleSpin}
              className={`h-6 px-2 rounded-[3px] flex items-center gap-1 text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                autoSpin
                  ? 'bg-[#00e5ff]/20 border border-[#00e5ff]/60 text-[#00e5ff]'
                  : 'border border-transparent text-slate-300 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <RefreshCw className={`w-3 h-3 ${autoSpin ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Spin</span>
            </button>
          </div>
        </div>

        {/* STUDIO OPTIONS DOCK — Right-side drawer on landscape phones, bottom dock on desktop/portrait */}
        <div
          className={`pointer-events-auto transition-[border-color] duration-300 ${dockAnim} ${
            isSideDock
              ? 'fixed top-0 right-0 bottom-0 z-20 w-[332px] max-w-[44vw] border-l-2 px-3 py-2.5 overflow-y-auto shadow-[-18px_0_48px_rgba(0,0,0,0.72)]'
              : 'relative z-10 w-full border-t-2 px-3 sm:px-5 pt-2.5 pb-2.5 shadow-[0_-18px_48px_rgba(0,0,0,0.72)]'
          }`}
          style={{
            background:
              'linear-gradient(180deg, rgba(16, 21, 31, 0.96) 0%, rgba(9, 12, 18, 0.97) 100%)',
            ...(isSideDock
              ? {
                  borderLeftColor: activeTeam.primary,
                  paddingTop: 'max(0.65rem, env(safe-area-inset-top))',
                  paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
                  paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
                }
              : {
                  borderTopColor: activeTeam.primary,
                  paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
                }),
          }}
        >
        <div className={`${isSideDock ? 'flex flex-col gap-2.5' : 'max-w-[1160px] mx-auto flex flex-col gap-2.5'}`}>
          {/* Tab Bar + Primary Race Launch Buttons */}
          <div className={`flex ${isSideDock ? 'flex-col-reverse gap-2' : 'flex-wrap sm:flex-nowrap items-center justify-between gap-2'} border-b border-white/10 pb-2 min-w-0`}>
            <div className={`flex items-center ${isSideDock ? 'flex-wrap gap-1' : 'justify-between sm:justify-start gap-0.5 sm:gap-1 w-full sm:w-auto sm:flex-1 overflow-x-auto no-scrollbar'} min-w-0 p-0.5 rounded-md bg-white/[0.03] border border-white/[0.06]`}>
              {tabs.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`h-8 [@media(max-height:520px)]:h-7 px-1.5 lg:px-3 [@media(max-height:520px)]:px-2 rounded flex items-center justify-center gap-1 lg:gap-1.5 text-[10px] lg:text-[11px] font-display font-bold uppercase tracking-normal lg:tracking-wider [@media(max-height:520px)]:tracking-normal flex-1 sm:flex-none shrink-0 whitespace-nowrap cursor-pointer transition-all ${
                      active
                        ? 'bg-white text-slate-950 shadow-[0_2px_10px_rgba(255,255,255,0.18)]'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.07]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 hidden lg:block [@media(max-height:520px)]:hidden shrink-0" />
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <button
                type="button"
                disabled={transitionPhase !== 'idle'}
                onClick={() => onStartMode('timetrial')}
                className="h-8 [@media(max-height:520px)]:h-7 px-2.5 lg:px-3 rounded border border-white/25 bg-white/[0.06] hover:bg-white/[0.14] text-white font-display font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:cursor-default"
              >
                <Timer className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="hidden lg:inline [@media(max-height:520px)]:hidden">Time Trial</span>
                <span className="lg:hidden [@media(max-height:520px)]:inline">TT</span>
              </button>
              <button
                type="button"
                data-start="true"
                disabled={transitionPhase !== 'idle'}
                onClick={() => onStartMode('race')}
                className="h-8 [@media(max-height:520px)]:h-7 px-3 lg:px-5 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-default shadow-[0_4px_16px_rgba(225,6,0,0.45)]"
              >
                <Play className="w-3.5 h-3.5 fill-white shrink-0" />
                Race
              </button>
            </div>
          </div>

          {/* ACTIVE TAB CONTENT */}
          <div key={tab} className="min-h-[62px] flex flex-col justify-center anim-tab-fade">
            {tab === 'livery' && !paintOpen && (
              <div className={`flex flex-col ${isSideDock ? 'gap-2.5' : 'sm:flex-row sm:items-center gap-2 sm:gap-3'}`}>
                <div className={`grid ${isSideDock ? 'grid-cols-6' : 'grid-cols-6 sm:grid-cols-12'} gap-1.5 flex-1`}>
                  {TEAMS.map((baseT) => {
                    const t = resolveTeamLivery(baseT, customLiveries[baseT.id]);
                    const selected = t.id === config.teamId;
                    const customized = hasCustomLivery(baseT, customLiveries[baseT.id]);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        title={`${t.name} (#${t.number})${customized ? ' · Custom Paint' : ''}`}
                        aria-label={`Select team ${t.name}`}
                        onClick={() => onChange({ teamId: t.id })}
                        className={`relative h-10 [@media(max-height:520px)]:h-8 rounded border flex items-center justify-center px-0.5 overflow-hidden transition-transform cursor-pointer ${
                          selected
                            ? 'border-white ring-1 ring-white scale-[1.06] z-10'
                            : 'border-white/25 opacity-92 hover:opacity-100 hover:scale-[1.03]'
                        }`}
                        style={{
                          background:
                            t.id === 'carbon'
                              ? 'linear-gradient(135deg, #f4f6fa 0%, #e5e9f0 56%, #14171c 100%)'
                              : t.id === 'cobalt'
                                ? 'linear-gradient(135deg, #eef2ff 0%, #1652cc 52%, #092666 100%)'
                                : t.id === 'volt'
                                  ? 'linear-gradient(135deg, #cfd6de 0%, #262b35 58%, #101218 100%)'
                                  : t.primary,
                        }}
                      >
                        <TeamLogo
                          teamId={t.id}
                          className={
                            t.id === 'volt'
                              ? 'w-[30px] h-[20px] [@media(max-height:520px)]:w-[24px] [@media(max-height:520px)]:h-[16px] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                              : 'w-[26px] h-[26px] [@media(max-height:520px)]:w-[21px] [@media(max-height:520px)]:h-[21px] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                          }
                        />
                        <span
                          className="absolute right-0 top-0 bottom-0 w-1 shrink-0"
                          style={{ backgroundColor: t.accent }}
                        />
                        {customized && (
                          <span className="absolute top-0.5 right-1.5 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_4px_rgba(0,0,0,0.85)]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className={`flex ${isSideDock ? 'flex-col items-stretch gap-2' : 'items-center justify-between sm:justify-end gap-2 shrink-0'}`}>
                  <button
                    type="button"
                    data-open-paint="true"
                    onClick={() => setPaintOpen(true)}
                    className={`h-9 [@media(max-height:520px)]:h-8 px-2.5 rounded border border-white/25 bg-white/[0.08] hover:bg-white/[0.16] hover:border-white/50 text-white text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                      isSideDock ? 'w-full' : 'shrink-0'
                    }`}
                  >
                    <span className="flex h-3.5 w-5 rounded-[2px] overflow-hidden border border-white/40 shrink-0">
                      <span className="flex-1 h-full" style={{ backgroundColor: activeTeam.primary }} />
                      <span className="flex-1 h-full" style={{ backgroundColor: activeTeam.secondary }} />
                      <span className="flex-1 h-full" style={{ backgroundColor: activeTeam.accent }} />
                    </span>
                    <Paintbrush className="w-3.5 h-3.5 text-amber-300" />
                    Paint Livery
                  </button>

                  <div className={`flex items-center gap-1.5 ${isSideDock ? 'grid grid-cols-3 w-full' : 'shrink-0'}`}>
                    {!isSideDock && (
                      <span className="hidden md:inline text-[10px] font-semibold uppercase tracking-widest text-slate-400">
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
                          className={`h-9 [@media(max-height:520px)]:h-7 px-2 sm:px-2.5 rounded border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                            config.compound === c
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                          <span className="hidden sm:inline">{meta.label}</span>
                          <span className="sm:hidden">{meta.short}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'livery' && paintOpen && (
              <div className="flex flex-col gap-2 anim-tab-fade">
                {/* Row 1: Back | Primary / Secondary / Accent channels | Reset */}
                <div className="flex items-center justify-between gap-1.5 flex-wrap sm:flex-nowrap">
                  <button
                    type="button"
                    data-close-paint="true"
                    onClick={() => setPaintOpen(false)}
                    className="order-1 h-8 [@media(max-height:520px)]:h-7 px-2 rounded border border-white/20 bg-white/[0.06] hover:bg-white/[0.14] text-slate-100 text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-0.5 cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Teams
                  </button>

                  <div className="order-3 sm:order-2 basis-full sm:basis-auto flex items-center gap-1.5 sm:flex-1 min-w-0">
                    {(['primary', 'secondary', 'accent'] as LiveryChannel[]).map((ch) => {
                      const active = paintChannel === ch;
                      const hex = activeTeam[ch];
                      const label = ch === 'primary' ? 'Primary' : ch === 'secondary' ? 'Secondary' : 'Accent';
                      return (
                        <button
                          key={ch}
                          type="button"
                          data-paint-channel={ch}
                          onClick={() => setPaintChannel(ch)}
                          className={`h-8 [@media(max-height:520px)]:h-7 px-2 sm:px-2.5 rounded border flex items-center justify-center sm:justify-start gap-1.5 flex-1 sm:flex-none min-w-0 cursor-pointer transition-colors ${
                            active
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-white/[0.05] text-slate-200 border-white/15 hover:border-white/40'
                          }`}
                        >
                          <span
                            className={`w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-[3px] border shrink-0 ${
                              active ? 'border-slate-900/40' : 'border-white/50'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                          <span className="text-[10.5px] font-display font-bold uppercase tracking-wider whitespace-nowrap">
                            {label}
                          </span>
                          <span
                            className={`hidden sm:inline font-mono-num text-[10px] uppercase ${
                              active ? 'text-slate-700' : 'text-slate-400'
                            }`}
                          >
                            {hex}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    data-reset-paint="true"
                    disabled={!isTeamCustomized}
                    onClick={() => onResetLivery(baseTeam.id)}
                    className={`order-2 sm:order-3 h-8 [@media(max-height:520px)]:h-7 px-2.5 rounded border text-[10.5px] font-display font-bold uppercase tracking-wider flex items-center gap-1 shrink-0 transition-colors ${
                      isTeamCustomized
                        ? 'border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 cursor-pointer'
                        : 'border-white/10 bg-white/[0.02] text-slate-500 cursor-default'
                    }`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>

                {/* Row 2: 12 F1 Paint Swatches + Custom Color Wheel + Quick Tires */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 flex-1">
                      {LIVERY_SWATCHES.map((swatch) => {
                        const selected = activeTeam[paintChannel].toLowerCase() === swatch.hex.toLowerCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            data-paint-swatch={swatch.hex}
                            title={`${swatch.label} (${swatch.hex.toUpperCase()})`}
                            aria-label={`Set ${paintChannel} color to ${swatch.label}`}
                            onClick={() => onUpdateLiveryColor(baseTeam.id, paintChannel, swatch.hex)}
                            className={`h-7 sm:h-7 [@media(max-height:520px)]:h-6 rounded border cursor-pointer transition-transform ${
                              selected
                                ? 'border-white ring-2 ring-white scale-[1.08] z-10'
                                : 'border-white/25 hover:border-white/70 hover:scale-[1.04]'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        );
                      })}
                    </div>

                    <label
                      title="Custom color picker"
                      className="relative h-7 [@media(max-height:520px)]:h-6 px-2 rounded border border-white/25 bg-white/[0.07] hover:border-white/60 flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/60 shrink-0"
                        style={{ backgroundColor: activeTeam[paintChannel] }}
                      />
                      <span className="font-mono-num text-[10px] text-slate-100 uppercase">
                        {activeTeam[paintChannel]}
                      </span>
                      <input
                        type="color"
                        data-paint-picker="true"
                        aria-label={`Pick custom ${paintChannel} color`}
                        value={activeTeam[paintChannel]}
                        onChange={(e) => onUpdateLiveryColor(baseTeam.id, paintChannel, e.target.value)}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div className="hidden lg:flex items-center gap-1 shrink-0">
                    {(['soft', 'medium', 'hard'] as TireCompound[]).map((c) => {
                      const meta = COMPOUND_META[c];
                      return (
                        <button
                          key={c}
                          type="button"
                          title={`${meta.label} compound`}
                          onClick={() => onChange({ compound: c })}
                          className={`h-7 w-7 rounded border flex items-center justify-center text-[10px] font-bold cursor-pointer ${
                            config.compound === c
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/35'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'story' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-1 min-w-0 overflow-x-auto">
                  <div className="rounded border border-[#00e5ff]/45 bg-[#00e5ff]/10 px-2.5 py-1 shrink-0">
                    <div className="text-[9px] uppercase tracking-wider text-[#00e5ff] font-display font-bold">
                      Apex & Ashes · {storyCompleted}/{STORY_EPISODES.length}
                    </div>
                    <div className="font-display italic font-bold text-xs text-white whitespace-nowrap">
                      Ep {activeStoryEp.episodeNumber}: {activeStoryEp.shortTitle}
                    </div>
                  </div>

                  <div className="rounded border border-white/12 bg-white/[0.04] px-2.5 py-1 shrink-0 flex items-center gap-2.5">
                    <div className="flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-[#00e5ff]" />
                      <div className="leading-tight">
                        <div className="text-[8.5px] uppercase tracking-wider text-slate-400">Loyalty</div>
                        <div className="font-mono-num text-[11px] font-bold text-white">{story.loyalty}</div>
                      </div>
                    </div>
                    <div className="w-px h-5 bg-white/10" />
                    <div className="flex items-center gap-1">
                      <Swords className="w-3.5 h-3.5 text-amber-400" />
                      <div className="leading-tight">
                        <div className="text-[8.5px] uppercase tracking-wider text-slate-400">Respect</div>
                        <div className="font-mono-num text-[11px] font-bold text-white">{story.respect}</div>
                      </div>
                    </div>
                  </div>

                  <div className="hidden lg:block text-[10.5px] text-slate-300 truncate min-w-0">
                    Valkyrie GP · <span className="text-white font-semibold">{story.playerUsername}</span> vs Julian Vance & Viktor Kroll
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-open-story="true"
                    onClick={onOpenStory}
                    className="h-9 px-3 rounded border border-[#00e5ff]/45 bg-[#00e5ff]/10 hover:bg-[#00e5ff]/20 text-[#00e5ff] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Story Hub
                  </button>
                  <button
                    type="button"
                    data-quick-launch-story="true"
                    disabled={transitionPhase !== 'idle'}
                    onClick={() => onLaunchStoryEpisode(activeStoryEp.episodeNumber)}
                    className="h-9 px-4 rounded bg-[#00e5ff] hover:bg-[#38ecff] text-slate-950 font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:cursor-default shadow-[0_4px_14px_rgba(0,229,255,0.35)]"
                  >
                    <Play className="w-3.5 h-3.5 fill-slate-950" />
                    Race Ep {activeStoryEp.episodeNumber}
                  </button>
                </div>
              </div>
            )}

            {tab === 'season' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                {!championship ? (
                  <>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 flex-1 min-w-0">
                      {SEASON_CALENDAR.map((entry, idx) => {
                        const c = CIRCUITS.find((ci) => ci.id === entry.circuitId) ?? CIRCUITS[0];
                        return (
                          <div
                            key={entry.circuitId}
                            className="rounded border border-white/15 bg-white/[0.04] px-2.5 py-1.5 shrink-0 flex items-center gap-2"
                          >
                            <span className="font-mono-num text-[9.5px] font-bold text-amber-300">
                              R{idx + 1}
                            </span>
                            <div className="leading-tight">
                              <div className="font-display italic font-bold text-xs text-white">
                                {c.shortName}
                              </div>
                              <div className="text-[9px] text-slate-400 uppercase">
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
                      className="h-9 px-4 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default shrink-0"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      Start Season
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 flex-1 min-w-0 overflow-x-auto">
                      <div className="rounded border border-amber-300/35 bg-amber-500/10 px-2.5 py-1 shrink-0">
                        <div className="text-[9px] uppercase tracking-wider text-amber-200">
                          {seasonDone
                            ? 'Championship Final'
                            : `Round ${seasonCompletedCount + 1}/${championship.rounds.length}`}
                        </div>
                        <div className="font-display italic font-bold text-xs text-white">
                          {seasonDone
                            ? `Finished P${playerDriverRow?.rank ?? '-'}`
                            : CIRCUITS.find((c) => c.id === championship.rounds[seasonRoundIdx]?.circuitId)?.shortName}
                        </div>
                      </div>

                      <div className="rounded border border-white/12 bg-white/[0.04] px-2.5 py-1 shrink-0">
                        <div className="text-[9px] uppercase tracking-wider text-slate-400">Drivers</div>
                        <div className="font-display italic font-bold text-xs text-white tabular-nums">
                          P{playerDriverRow?.rank ?? '-'} · {playerDriverRow?.points ?? 0} pts
                        </div>
                      </div>

                      <div className="rounded border border-white/12 bg-white/[0.04] px-2.5 py-1 shrink-0 hidden sm:block">
                        <div className="text-[9px] uppercase tracking-wider text-slate-400">Constructors</div>
                        <div className="font-display italic font-bold text-xs text-white tabular-nums">
                          P{playerConstructorRow?.rank ?? '-'} · {playerConstructorRow?.points ?? 0} pts
                        </div>
                      </div>

                      <div className="hidden lg:flex items-center gap-1 shrink-0">
                        {championship.rounds.map((r, idx) => {
                          const c = CIRCUITS.find((ci) => ci.id === r.circuitId) ?? CIRCUITS[0];
                          const isNext = idx === seasonRoundIdx;
                          return (
                            <span
                              key={r.circuitId}
                              title={`R${r.roundNumber} ${c.shortName}`}
                              className={`px-1.5 py-0.5 rounded font-mono-num text-[9.5px] font-bold border ${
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

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-open-standings="true"
                        onClick={onOpenStandings}
                        className="h-9 px-3 rounded border border-white/25 bg-white/[0.08] hover:bg-white/[0.16] text-white font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trophy className="w-3.5 h-3.5 text-amber-300" />
                        Standings
                      </button>
                      {!seasonDone && seasonRoundIdx >= 0 ? (
                        <button
                          type="button"
                          data-race-next-round="true"
                          disabled={transitionPhase !== 'idle'}
                          onClick={() => onRaceChampionshipRound(seasonRoundIdx)}
                          className="h-9 px-4 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:cursor-default shadow-[0_4px_14px_rgba(225,6,0,0.4)]"
                        >
                          <Play className="w-3.5 h-3.5 fill-white" />
                          Race R{seasonRoundIdx + 1}
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-start-new-season="true"
                          disabled={transitionPhase !== 'idle'}
                          onClick={onStartChampionship}
                          className="h-9 px-4 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:cursor-default"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          New Season
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === 'track' && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 flex-1">
                  {CIRCUITS.map((c) => {
                    const selected = c.id === config.circuitId;
                    const rec = records[c.id];
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onChange({ circuitId: c.id as CircuitId, laps: c.defaultLaps })}
                        className={`rounded-md border px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-all ${
                          selected
                            ? 'bg-gradient-to-br from-[#e10600]/28 to-[#e10600]/10 border-[#e10600] shadow-[0_0_0_1px_rgba(225,6,0,0.35)]'
                            : 'bg-white/[0.04] border-white/12 hover:bg-white/[0.07] hover:border-white/30'
                        }`}
                      >
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono-num text-[9px] font-bold px-1 py-[1px] rounded-[2px] bg-white/10 text-slate-200 shrink-0">
                              {c.countryCode}
                            </span>
                            <span className="font-display italic font-bold text-xs text-white truncate">
                              {c.shortName}
                            </span>
                          </div>
                          <div className="text-[9.5px] text-slate-300/90 truncate font-mono-num">
                            {c.lengthLabel} · {c.corners}T{rec ? ` · ${formatLapTime(rec.bestLapMs)}` : ''}
                          </div>
                        </div>
                        <svg viewBox="0 0 100 100" className="w-9 h-9 shrink-0">
                          <path
                            d={buildCircuitSvgPath(c)}
                            fill="none"
                            stroke="rgba(0,0,0,0.55)"
                            strokeWidth="10"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                          <path
                            d={buildCircuitSvgPath(c)}
                            fill="none"
                            stroke={selected ? '#ff5a52' : 'rgba(226,232,240,0.82)'}
                            strokeWidth="5.5"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mr-1">
                    Laps
                  </span>
                  {LAP_OPTIONS.map((laps) => (
                    <button
                      key={laps}
                      type="button"
                      onClick={() => onChange({ laps })}
                      className={`w-8 h-8 rounded border font-mono-num text-xs font-bold cursor-pointer ${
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

                <div className={`flex items-center justify-between sm:justify-start gap-2 ${isSideDock ? 'flex-wrap' : 'sm:col-span-3'}`}>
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
                  <div className="hidden sm:flex items-center gap-2 ml-auto">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                      Ghost
                    </span>
                    <button
                      type="button"
                      onClick={() => onChange({ ghostEnabled: config.ghostEnabled === false ? true : false })}
                      className={`px-3 py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                        config.ghostEnabled !== false
                          ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                          : 'bg-white/[0.04] text-slate-400 border-white/15 hover:border-white/35'
                      }`}
                    >
                      {config.ghostEnabled !== false ? 'Ghost ON (G)' : 'Ghost OFF'}
                    </button>
                  </div>
                </div>

                <div className="flex sm:hidden items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 w-16">
                    Ghost
                  </span>
                  <button
                    type="button"
                    onClick={() => onChange({ ghostEnabled: config.ghostEnabled === false ? true : false })}
                    className={`px-3 py-1 text-[11px] font-semibold rounded border cursor-pointer flex-1 ${
                      config.ghostEnabled !== false
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                        : 'bg-white/[0.04] text-slate-400 border-white/15 hover:border-white/35'
                    }`}
                  >
                    {config.ghostEnabled !== false ? 'Ghost Car ON (G)' : 'Ghost Car OFF'}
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
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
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
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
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
          </div>
        </div>
        </div>
      </div>
    </div>
      )}
    </>
  );
};
