/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChampionshipSeason,
  computeDriverStandings,
  createChampionshipSeason,
  getCurrentRoundIndex,
  getOpponentTeamIds,
  isSeasonComplete,
  recordRoundResult,
} from './game/championship';
import { CIRCUITS, getCircuitById } from './game/circuits';
import { CustomLiveriesMap, LiveryChannel, normalizeHexColor, resolveTeamLivery } from './game/livery';
import { RaceEngine } from './game/raceEngine';
import {
  loadChampionship,
  loadCustomLiveries,
  loadRecords,
  loadStoryState,
  saveChampionship,
  saveCustomLiveries,
  saveStoryState,
} from './game/storage';
import {
  applyStoryChoice,
  buildCompactGridBriefing,
  buildEpisodePayload,
  buildFinalLapReaction,
  completeStoryEpisode,
  createInitialStoryState,
  getChapterMeta,
  getEpisodeByNumber,
  getJulianStartPosition,
  normalizePlayerUsername,
  STORY_EPISODES,
  StoryChoiceKey,
  StoryState,
  VALKYRIE_TEAM_ID,
} from './game/storyMode';
import { GameState, HudSnapshot, RaceConfig, RecordsMap, TEAMS } from './game/types';
import { ChampionshipModal } from './components/ChampionshipModal';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenu } from './components/MainMenu';
import { RaceHud } from './components/RaceHud';
import {
  FinishChampionshipSummary,
  FinishModal,
  FinishStorySummary,
  PauseModal,
} from './components/RaceModals';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { StoryModal } from './components/StoryModal';
import {
  ActiveRadioPopup,
  ActiveStoryChoicePrompt,
  StoryRadioHud,
} from './components/StoryRadioHud';
import { ScreenTransitionPhase, TransitionShutter } from './components/TransitionShutter';
import {
  buildPhotoCssFilter,
  DEFAULT_PHOTO_SETTINGS,
  PhotoPresetId,
  PhotoSettings,
} from './game/photoMode';

const DEFAULT_CONFIG: RaceConfig = {
  circuitId: 'monza',
  teamId: 'rosso',
  mode: 'race',
  weather: 'dry',
  assists: 'standard',
  difficulty: 'pro',
  compound: 'soft',
  laps: 3,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const titleViewRef = useRef<'menu' | 'garage'>('menu');
  const transitionBusyRef = useRef(false);
  const transitionTimersRef = useRef<number[]>([]);
  const requestTitleViewRef = useRef<(view: 'menu' | 'garage') => void>(() => {});

  const [config, setConfig] = useState<RaceConfig>(DEFAULT_CONFIG);
  const [gameState, setGameState] = useState<GameState>('title');
  const [titleView, setTitleView] = useState<'menu' | 'garage'>('menu');
  const [garageLaunching, setGarageLaunching] = useState(false);
  const [launchAccentOverride, setLaunchAccentOverride] = useState<string | null>(null);
  const [transitionPhase, setTransitionPhase] = useState<ScreenTransitionPhase>('idle');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [records, setRecords] = useState<RecordsMap>(() => loadRecords());
  const [customLiveries, setCustomLiveries] = useState<CustomLiveriesMap>(() => loadCustomLiveries());
  const customLiveriesRef = useRef<CustomLiveriesMap>(customLiveries);
  const [championship, setChampionship] = useState<ChampionshipSeason | null>(() => loadChampionship());
  const championshipRef = useRef<ChampionshipSeason | null>(championship);
  const activeChampRoundRef = useRef<number | null>(null);
  const [standingsOpen, setStandingsOpen] = useState(false);
  const [finishChampSummary, setFinishChampSummary] = useState<FinishChampionshipSummary | null>(null);

  const [storyState, setStoryState] = useState<StoryState>(() => loadStoryState());
  const storyStateRef = useRef<StoryState>(storyState);
  const [activeStoryEp, setActiveStoryEp] = useState<number | null>(null);
  const activeStoryEpRef = useRef<number | null>(null);
  const [storyOpen, setStoryOpen] = useState(false);
  const [finishStorySummary, setFinishStorySummary] = useState<FinishStorySummary | null>(null);
  const [activeRadio, setActiveRadio] = useState<ActiveRadioPopup | null>(null);
  const [activeChoicePrompt, setActiveChoicePrompt] = useState<ActiveStoryChoicePrompt | null>(null);
  const radioClearTimerRef = useRef<number>(0);
  const storyFiredTriggersRef = useRef<Set<string>>(new Set());
  const episodeStartStatsRef = useRef<{ loyalty: number; respect: number }>({ loyalty: 50, respect: 50 });

  const [photoSettings, setPhotoSettings] = useState<PhotoSettings>(DEFAULT_PHOTO_SETTINGS);

  // Loading screen state tied to real RaceEngine milestones + first rendered frame
  const [loadProgress, setLoadProgress] = useState(8);
  const [loadStatus, setLoadStatus] = useState('Preparing paddock telemetry');
  const [loadingVisible, setLoadingVisible] = useState(true);

  const clearTransitionTimers = () => {
    for (const id of transitionTimersRef.current) {
      window.clearTimeout(id);
      window.cancelAnimationFrame(id);
    }
    transitionTimersRef.current = [];
  };

  useEffect(() => {
    titleViewRef.current = titleView;
  }, [titleView]);

  useEffect(() => {
    customLiveriesRef.current = customLiveries;
  }, [customLiveries]);

  useEffect(() => {
    championshipRef.current = championship;
  }, [championship]);

  useEffect(() => {
    storyStateRef.current = storyState;
  }, [storyState]);

  const showRadioPopup = (popup: ActiveRadioPopup, durationMs = 5200) => {
    window.clearTimeout(radioClearTimerRef.current);
    setActiveRadio(popup);
    radioClearTimerRef.current = window.setTimeout(() => {
      setActiveRadio((curr) => (curr?.keyId === popup.keyId ? null : curr));
    }, durationMs);
  };

  const resetStoryRuntimeOverlays = () => {
    window.clearTimeout(radioClearTimerRef.current);
    setActiveRadio(null);
    setActiveChoicePrompt(null);
    storyFiredTriggersRef.current = new Set();
  };

  // Drive live <16-word team radio popups & 2-option tactical choice triggers from live race HUD milestones
  useEffect(() => {
    if (gameState !== 'playing' || !hud || activeStoryEp === null) return;
    if (hud.preRacePhase !== 'none' || hud.countdownStage >= 0) return;

    const fired = storyFiredTriggersRef.current;
    const payload = buildEpisodePayload(activeStoryEp, storyStateRef.current, 'PRE_RACE_GRID');

    // Trigger 1: Lights out opening radio line
    if (!fired.has('LIGHTS_OUT') && hud.lap === 1) {
      fired.add('LIGHTS_OUT');
      const r1 = payload.live_radio_lines[0];
      if (r1) {
        showRadioPopup({ speaker: r1.speaker, role: r1.role, text: r1.text, keyId: `${activeStoryEp}_r1_${Date.now()}` });
      }
    }

    // Trigger 2: Mid-race radio line & interactive 2-option Tactical Choice
    const choiceLap = Math.min(2, Math.max(1, hud.totalLaps));
    if (!fired.has('LAP_MID') && (hud.lap >= choiceLap || hud.currentLapMs > 18000)) {
      fired.add('LAP_MID');
      const r2 = payload.live_radio_lines[1];
      if (r2) {
        showRadioPopup({ speaker: r2.speaker, role: r2.role, text: r2.text, keyId: `${activeStoryEp}_r2_${Date.now()}` });
      }
      const epRec = storyStateRef.current.episodes[activeStoryEp];
      if (!epRec?.choiceKey) {
        setActiveChoicePrompt({
          episodeNumber: activeStoryEp,
          prompt: payload.player_choice.prompt,
          trigger: payload.player_choice.trigger,
          options: payload.player_choice.options,
        });
      }
    }

    // Trigger 3: Dynamic final-lap radio reaction driven by the player's Lap 2 choice
    if (!fired.has('FINAL_LAP') && hud.totalLaps > 1 && hud.lap >= hud.totalLaps) {
      fired.add('FINAL_LAP');
      const choiceKey = storyStateRef.current.episodes[activeStoryEp]?.choiceKey ?? null;
      const reaction = buildFinalLapReaction(activeStoryEp, choiceKey, storyStateRef.current.playerUsername);
      showRadioPopup({
        speaker: reaction.speaker,
        role: reaction.role,
        text: reaction.text,
        keyId: `${activeStoryEp}_r3_${Date.now()}`,
      });
    }
  }, [gameState, hud?.lap, hud?.preRacePhase, hud?.countdownStage, activeStoryEp]);

  useEffect(() => {
    document.body.dataset.state = 'title';
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const isAutostart = params.get('autostart') === '1';
    const mountTime = performance.now();
    let engine: RaceEngine | null = null;
    let dismissTimer = 0;
    let disposed = false;

    // Defer engine boot by one frame so the branded LoadingScreen paints immediately
    const bootRaf = window.requestAnimationFrame(() => {
      if (disposed) return;

      let targetProgress = 8;
      let latestLabel = 'Preparing paddock telemetry';

      engine = new RaceEngine(container, DEFAULT_CONFIG, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onStateChange: (nextState) => {
          setGameState(nextState);
          if (nextState === 'photo' && engine) {
            setPhotoSettings(engine.getPhotoSettings());
          }
        },
        onRecordsChange: (nextRecords) => setRecords({ ...nextRecords }),
        onRaceFinished: (standings) => {
          const storyEpNum = activeStoryEpRef.current;
          if (storyEpNum !== null) {
            const playerEntry = standings.find((s) => s.isPlayer);
            const pos = playerEntry?.position ?? standings.length;
            const epDef = getEpisodeByNumber(storyEpNum);
            const updatedStory = completeStoryEpisode(storyStateRef.current, storyEpNum, pos);
            storyStateRef.current = updatedStory;
            setStoryState(updatedStory);
            saveStoryState(updatedStory);
            setActiveChoicePrompt(null);
            setFinishChampSummary(null);
            const epRec = updatedStory.episodes[storyEpNum];
            setFinishStorySummary({
              episodeNumber: storyEpNum,
              episodeTitle: epDef.shortTitle,
              targetPosition: epDef.targetPosition,
              targetMet: pos <= epDef.targetPosition,
              choiceKey: epRec?.choiceKey ?? null,
              loyalty: updatedStory.loyalty,
              respect: updatedStory.respect,
              loyaltyDelta: updatedStory.loyalty - episodeStartStatsRef.current.loyalty,
              respectDelta: updatedStory.respect - episodeStartStatsRef.current.respect,
              hasNextEpisode: storyEpNum < STORY_EPISODES.length,
            });
            return;
          }

          setFinishStorySummary(null);
          const roundIdx = activeChampRoundRef.current;
          const activeSeason = championshipRef.current;
          if (roundIdx === null || !activeSeason) {
            setFinishChampSummary(null);
            return;
          }
          const updated = recordRoundResult(activeSeason, roundIdx, standings);
          if (updated === activeSeason) return;
          championshipRef.current = updated;
          setChampionship(updated);
          saveChampionship(updated);

          const finishedRound = updated.rounds[roundIdx];
          const pointsByTeamCode: Record<string, { points: number; fastestLap: boolean }> = {};
          for (const res of finishedRound.results) {
            pointsByTeamCode[res.teamCode] = { points: res.points, fastestLap: res.fastestLap };
          }
          const playerRoundRes = finishedRound.results.find(
            (r) => r.isPlayer || r.teamId === updated.playerTeamId
          );
          const driverStandings = computeDriverStandings(updated);
          const playerStanding = driverStandings.find((d) => d.isPlayer);
          const nextIdx = getCurrentRoundIndex(updated);
          const nextCircuit =
            nextIdx >= 0 ? CIRCUITS.find((c) => c.id === updated.rounds[nextIdx].circuitId) ?? null : null;

          setFinishChampSummary({
            roundNumber: finishedRound.roundNumber,
            totalRounds: updated.rounds.length,
            isSeasonComplete: isSeasonComplete(updated),
            playerPointsEarned: playerRoundRes?.points ?? 0,
            playerGotFastestLap: Boolean(playerRoundRes?.fastestLap),
            playerSeasonRank: playerStanding?.rank ?? 1,
            playerSeasonPoints: playerStanding?.points ?? 0,
            pointsByTeamCode,
            nextCircuitName: nextCircuit?.shortName ?? null,
          });
        },
        onRequestTitleView: (nextView) => requestTitleViewRef.current(nextView),
        onLoadProgress: (progress, label) => {
          if (disposed) return;
          targetProgress = Math.max(targetProgress, progress);
          latestLabel = label;

          if (isAutostart) {
            setLoadProgress(targetProgress);
            setLoadStatus(latestLabel);
            if (targetProgress >= 100) {
              setLoadingVisible(false);
            }
            return;
          }

          if (targetProgress < 100) {
            setLoadProgress(targetProgress);
            setLoadStatus(latestLabel);
          } else {
            // Smoothly finish the 5-light start gantry animation before fading out
            const elapsed = performance.now() - mountTime;
            const minDisplayMs = 1450;
            const waitMs = Math.max(240, minDisplayMs - elapsed);
            setLoadProgress(92);
            setLoadStatus('Synchronizing grid telemetry');
            dismissTimer = window.setTimeout(() => {
              if (disposed) return;
              setLoadProgress(100);
              setLoadStatus('Lights out — ready to race');
              dismissTimer = window.setTimeout(() => {
                if (disposed) return;
                setLoadingVisible(false);
                // Synchronize sunset hero camera push-in & logo/bar entrance as loading curtains part
                setTransitionPhase('menu-arrive');
                engine?.playMenuArrivalCamera();
                const arriveTimer = window.setTimeout(() => {
                  if (disposed) return;
                  setTransitionPhase((prev) => (prev === 'menu-arrive' ? 'idle' : prev));
                }, 860);
                transitionTimersRef.current.push(arriveTimer);
              }, 340);
            }, waitMs);
          }
        },
      });
      engineRef.current = engine;

      // Support ?autostart=1 to jump directly into active gameplay (skipping intro showcase)
      if (isAutostart) {
        engine.startRace(false, true);
      }
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(bootRaf);
      window.clearTimeout(dismissTimer);
      window.clearTimeout(radioClearTimerRef.current);
      clearTransitionTimers();
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleConfigChange = (partial: Partial<RaceConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.setConfig(partial);
      return next;
    });
  };

  const handleUpdateLiveryColor = (teamId: string, channel: LiveryChannel, hex: string) => {
    const normalized = normalizeHexColor(hex);
    if (!normalized) return;
    const prev = customLiveriesRef.current;
    const next: CustomLiveriesMap = {
      ...prev,
      [teamId]: {
        ...(prev[teamId] ?? {}),
        [channel]: normalized,
      },
    };
    customLiveriesRef.current = next;
    setCustomLiveries(next);
    saveCustomLiveries(next);
    engineRef.current?.setCustomLiveries(next);
  };

  const handleResetLivery = (teamId: string) => {
    const prev = customLiveriesRef.current;
    if (!prev[teamId]) return;
    const next: CustomLiveriesMap = { ...prev };
    delete next[teamId];
    customLiveriesRef.current = next;
    setCustomLiveries(next);
    saveCustomLiveries(next);
    engineRef.current?.setCustomLiveries(next);
  };

  const runGarageLaunchCutscene = (
    outPhase: ScreenTransitionPhase,
    inPhase: ScreenTransitionPhase,
    accentHex: string | null,
    onSwapToGrid: () => void
  ) => {
    setLaunchAccentOverride(accentHex);
    setGarageLaunching(true);
    engineRef.current?.beginTitleCameraExit('race');

    // Keep the shutter open for 1420ms so the player sees the rear camera sweep + rev glow + rev SFX!
    const shutterTimer = window.setTimeout(() => {
      setTransitionPhase(outPhase);

      const swapTimer = window.setTimeout(() => {
        onSwapToGrid();

        const revealRaf = window.requestAnimationFrame(() => {
          const cushionTimer = window.setTimeout(() => {
            setTransitionPhase(inPhase);
            const doneTimer = window.setTimeout(() => {
              setTransitionPhase('idle');
              setGarageLaunching(false);
              setLaunchAccentOverride(null);
              transitionBusyRef.current = false;
            }, 620);
            transitionTimersRef.current.push(doneTimer);
          }, 45);
          transitionTimersRef.current.push(cushionTimer);
        });
        transitionTimersRef.current.push(revealRaf);
      }, 380);
      transitionTimersRef.current.push(swapTimer);
    }, 1420);
    transitionTimersRef.current.push(shutterTimer);
  };

  const handleStartMode = (mode: 'race' | 'timetrial', partial?: Partial<RaceConfig>) => {
    if (transitionBusyRef.current) return;
    transitionBusyRef.current = true;
    clearTransitionTimers();

    // Standard Quick Race / Time Trial clears active Championship & Story tracking
    activeChampRoundRef.current = null;
    setFinishChampSummary(null);
    activeStoryEpRef.current = null;
    setActiveStoryEp(null);
    setFinishStorySummary(null);
    resetStoryRuntimeOverlays();
    engineRef.current?.setStoryGaragePreview(false);

    const isTT = mode === 'timetrial';
    const outPhase: ScreenTransitionPhase = isTT ? 'to-tt-out' : 'to-race-out';
    const inPhase: ScreenTransitionPhase = isTT ? 'to-tt-in' : 'to-race-in';

    runGarageLaunchCutscene(outPhase, inPhase, null, () => {
      const nextPartial: Partial<RaceConfig> = partial
        ? { ...partial, mode, opponentTeamIds: undefined, story: undefined }
        : { mode, opponentTeamIds: undefined, story: undefined };
      setConfig((prev) => {
        const next = { ...prev, ...nextPartial };
        engineRef.current?.setConfig(nextPartial);
        return next;
      });
      engineRef.current?.startRace();
    });
  };

  const launchChampionshipRound = (season: ChampionshipSeason, roundIndex: number) => {
    if (transitionBusyRef.current) return;
    const round = season.rounds[roundIndex];
    if (!round) return;

    transitionBusyRef.current = true;
    clearTransitionTimers();
    activeChampRoundRef.current = roundIndex;
    activeStoryEpRef.current = null;
    setActiveStoryEp(null);
    setFinishStorySummary(null);
    resetStoryRuntimeOverlays();
    engineRef.current?.setStoryGaragePreview(false);
    setFinishChampSummary(null);
    setStandingsOpen(false);

    const champTeamBase = TEAMS.find((t) => t.id === season.playerTeamId) ?? TEAMS[0];
    const champTeam = resolveTeamLivery(champTeamBase, customLiveriesRef.current[champTeamBase.id]);
    const champGlowHex = champTeam.id === 'valkyrie' ? champTeam.accent : champTeam.primary;

    runGarageLaunchCutscene('to-race-out', 'to-race-in', champGlowHex, () => {
      const nextPartial: Partial<RaceConfig> = {
        circuitId: round.circuitId,
        teamId: season.playerTeamId,
        mode: 'race',
        weather: round.weather,
        difficulty: season.difficulty,
        assists: season.assists,
        laps: season.laps,
        opponentTeamIds: getOpponentTeamIds(season),
        story: undefined,
      };
      setConfig((prev) => {
        const next = { ...prev, ...nextPartial };
        engineRef.current?.setConfig(nextPartial);
        return next;
      });
      engineRef.current?.startRace();
    });
  };

  const handleStartChampionship = () => {
    const fresh = createChampionshipSeason({
      playerTeamId: config.teamId,
      laps: config.laps,
      difficulty: config.difficulty,
      assists: config.assists,
    });
    championshipRef.current = fresh;
    setChampionship(fresh);
    saveChampionship(fresh);
    setStandingsOpen(true);
  };

  const handleRaceChampionshipRound = (roundIndex: number) => {
    const active = championshipRef.current;
    if (!active) return;
    launchChampionshipRound(active, roundIndex);
  };

  const handleResetChampionship = () => {
    activeChampRoundRef.current = null;
    championshipRef.current = null;
    setChampionship(null);
    setFinishChampSummary(null);
    setStandingsOpen(false);
    saveChampionship(null);
  };

  const handleStoryUsernameChange = (raw: string) => {
    const next: StoryState = {
      ...storyStateRef.current,
      playerUsername: raw.slice(0, 18),
    };
    storyStateRef.current = next;
    setStoryState(next);
    saveStoryState({
      ...next,
      playerUsername: normalizePlayerUsername(next.playerUsername),
    });
  };

  const handleSelectStoryEpisode = (episodeNumber: number) => {
    const next: StoryState = {
      ...storyStateRef.current,
      selectedEpisode: episodeNumber,
    };
    storyStateRef.current = next;
    setStoryState(next);
    saveStoryState(next);
  };

  const handleSelectStoryChoice = (choiceKey: StoryChoiceKey) => {
    const epNum = activeStoryEpRef.current;
    if (epNum === null) return;
    const { nextState, option } = applyStoryChoice(storyStateRef.current, epNum, choiceKey);
    storyStateRef.current = nextState;
    setStoryState(nextState);
    saveStoryState(nextState);
    setActiveChoicePrompt(null);
    showRadioPopup(
      {
        speaker: option.reactionSpeaker,
        role: option.reactionSpeaker === 'MARCUS' ? 'Race Engineer' : option.reactionSpeaker,
        text: option.reactionLine,
        keyId: `${epNum}_choice_${choiceKey}_${Date.now()}`,
      },
      5600
    );
  };

  const handleResetStory = () => {
    const fresh = createInitialStoryState(storyStateRef.current.playerUsername);
    storyStateRef.current = fresh;
    setStoryState(fresh);
    saveStoryState(fresh);
    setFinishStorySummary(null);
    resetStoryRuntimeOverlays();
  };

  const launchStoryEpisode = (episodeNumber: number) => {
    if (transitionBusyRef.current) return;
    const ep = getEpisodeByNumber(episodeNumber);
    const ch = getChapterMeta(ep.chapter);
    const username = normalizePlayerUsername(storyStateRef.current.playerUsername);

    const updatedStory = { ...storyStateRef.current, selectedEpisode: ep.episodeNumber, playerUsername: username };
    episodeStartStatsRef.current = { loyalty: updatedStory.loyalty, respect: updatedStory.respect };
    storyStateRef.current = updatedStory;
    setStoryState(updatedStory);
    saveStoryState(updatedStory);

    transitionBusyRef.current = true;
    clearTransitionTimers();
    activeChampRoundRef.current = null;
    setFinishChampSummary(null);
    activeStoryEpRef.current = ep.episodeNumber;
    setActiveStoryEp(ep.episodeNumber);
    setFinishStorySummary(null);
    setStoryOpen(false);
    resetStoryRuntimeOverlays();
    engineRef.current?.setStoryGaragePreview(true);

    runGarageLaunchCutscene('to-race-out', 'to-race-in', '#00e5ff', () => {
      engineRef.current?.setStoryGaragePreview(false);
      const nextPartial: Partial<RaceConfig> = {
        circuitId: ep.circuitId,
        teamId: VALKYRIE_TEAM_ID,
        mode: 'race',
        weather: ep.weather,
        compound: ep.compound,
        laps: ep.laps,
        opponentTeamIds: undefined,
        story: {
          episodeNumber: ep.episodeNumber,
          episodeTitle: ep.shortTitle,
          chapterTitle: ch.title,
          venueLabel: ep.venue,
          visualSceneCue: ep.visualSceneCue.replace('[VISUAL_SCENE]', '').trim(),
          playerUsername: username,
          julianTeamId: 'julian_valkyrie',
          viktorTeamId: 'viktor_apex',
          playerGridSlot: ep.playerGridSlot,
          targetPosition: ep.targetPosition,
          atmosphere: ep.atmosphere,
          neonTheme: ep.neonTheme,
        },
      };
      setConfig((prev) => {
        const next = { ...prev, ...nextPartial };
        engineRef.current?.setConfig(nextPartial);
        return next;
      });
      engineRef.current?.startRace();
    });
  };

  const handleNextCircuit = () => {
    const storyEpNum = activeStoryEpRef.current;
    if (storyEpNum !== null) {
      if (storyEpNum < STORY_EPISODES.length) {
        launchStoryEpisode(storyEpNum + 1);
      } else {
        setStoryOpen(true);
      }
      return;
    }
    const activeSeason = championshipRef.current;
    if (activeChampRoundRef.current !== null && activeSeason) {
      const nextIdx = getCurrentRoundIndex(activeSeason);
      if (nextIdx >= 0) {
        launchChampionshipRound(activeSeason, nextIdx);
        return;
      }
      setStandingsOpen(true);
      return;
    }
    const idx = CIRCUITS.findIndex((c) => c.id === config.circuitId);
    const nextCircuit = CIRCUITS[(idx + 1) % CIRCUITS.length];
    handleConfigChange({ circuitId: nextCircuit.id, laps: nextCircuit.defaultLaps, opponentTeamIds: undefined, story: undefined });
    engineRef.current?.startRace();
  };

  const handleToggleMusic = () => {
    engineRef.current?.toggleMusic();
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  const handleStoryTabChange = useCallback((active: boolean) => {
    engineRef.current?.setStoryGaragePreview(active);
  }, []);

  const handleGarageCameraPreset = useCallback(
    (preset: 'hero' | 'front' | 'side' | 'rear' | 'top') => {
      engineRef.current?.setGarageCameraPreset(preset);
    },
    []
  );

  const handleToggleGarageAutoSpin = useCallback((enabled: boolean) => {
    engineRef.current?.setGarageAutoSpin(enabled);
  }, []);

  const handleSetTitleView = (view: 'menu' | 'garage') => {
    if (transitionBusyRef.current || titleViewRef.current === view) return;
    transitionBusyRef.current = true;
    clearTransitionTimers();

    const toGarage = view === 'garage';
    setTransitionPhase(toGarage ? 'to-garage-out' : 'to-menu-out');
    engineRef.current?.beginTitleCameraExit(view);

    const swapDelayMs = toGarage ? 380 : 300;
    const settleDurationMs = toGarage ? 680 : 580;

    const swapTimer = window.setTimeout(() => {
      // Swap 3D scene while completely covered by the dark pit-lane shutter
      engineRef.current?.setTitleView(view);
      setTitleView(view);
      titleViewRef.current = view;

      const revealRaf = window.requestAnimationFrame(() => {
        const cushionTimer = window.setTimeout(() => {
          setTransitionPhase(toGarage ? 'to-garage-in' : 'to-menu-in');
          const doneTimer = window.setTimeout(() => {
            setTransitionPhase('idle');
            transitionBusyRef.current = false;
          }, settleDurationMs);
          transitionTimersRef.current.push(doneTimer);
        }, 45);
        transitionTimersRef.current.push(cushionTimer);
      });
      transitionTimersRef.current.push(revealRaf);
    }, swapDelayMs);
    transitionTimersRef.current.push(swapTimer);
  };

  requestTitleViewRef.current = handleSetTitleView;

  const handleReturnToTitle = () => {
    if (transitionBusyRef.current) return;
    transitionBusyRef.current = true;
    clearTransitionTimers();

    setTransitionPhase('to-menu-out');
    resetStoryRuntimeOverlays();
    engineRef.current?.beginTitleCameraExit('menu');

    const swapTimer = window.setTimeout(() => {
      setTitleView('menu');
      titleViewRef.current = 'menu';
      engineRef.current?.returnToTitle();
      engineRef.current?.playMenuArrivalCamera();

      const revealRaf = window.requestAnimationFrame(() => {
        const cushionTimer = window.setTimeout(() => {
          setTransitionPhase('to-menu-in');
          const doneTimer = window.setTimeout(() => {
            setTransitionPhase('idle');
            transitionBusyRef.current = false;
          }, 620);
          transitionTimersRef.current.push(doneTimer);
        }, 45);
        transitionTimersRef.current.push(cushionTimer);
      });
      transitionTimersRef.current.push(revealRaf);
    }, 350);
    transitionTimersRef.current.push(swapTimer);
  };

  const handleOpenPhotoMode = () => {
    const initial = engineRef.current?.enterPhotoMode();
    if (initial) {
      setPhotoSettings(initial);
    }
  };

  const handlePhotoChange = (partial: Partial<PhotoSettings>) => {
    setPhotoSettings((prev) => ({ ...prev, ...partial }));
    engineRef.current?.setPhotoSettings(partial);
  };

  const handlePhotoPreset = (preset: PhotoPresetId) => {
    const patch = engineRef.current?.applyPhotoPreset(preset);
    if (patch) {
      setPhotoSettings((prev) => ({ ...prev, ...patch }));
    }
  };

  const handlePhotoAutoFocus = () => {
    const dist = engineRef.current?.autoFocusPhotoOnCar();
    if (typeof dist === 'number') {
      setPhotoSettings((prev) => ({ ...prev, focusDistance: dist }));
    }
  };

  const activeCircuit = getCircuitById(config.circuitId);
  const baseTeam = TEAMS.find((t) => t.id === config.teamId) ?? TEAMS[0];
  const activeTeam = resolveTeamLivery(baseTeam, customLiveries[baseTeam.id]);
  const canvasFilter =
    gameState === 'photo' ? buildPhotoCssFilter(photoSettings) : undefined;

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#0b0e14]"
      onPointerDown={() => {
        engineRef.current?.unlockAudio();
      }}
    >
      {/* Isolated WebGL canvas mount point (live photo filter applied only in Photo Mode) */}
      <div
        ref={mountRef}
        data-testid="race-canvas-container"
        className="w-full h-full"
        style={canvasFilter ? { filter: canvasFilter } : undefined}
      />

      {gameState === 'title' && (
        <MainMenu
          titleView={titleView}
          transitionPhase={transitionPhase}
          config={config}
          records={records}
          customLiveries={customLiveries}
          championship={championship}
          story={storyState}
          musicMuted={hud?.musicMuted ?? false}
          sfxMuted={hud?.muted ?? false}
          onSetTitleView={handleSetTitleView}
          onToggleMusic={handleToggleMusic}
          onToggleMute={handleToggleMute}
          onChange={handleConfigChange}
          onUpdateLiveryColor={handleUpdateLiveryColor}
          onResetLivery={handleResetLivery}
          onStartMode={handleStartMode}
          onStartChampionship={handleStartChampionship}
          onRaceChampionshipRound={handleRaceChampionshipRound}
          onOpenStandings={() => setStandingsOpen(true)}
          onOpenStory={() => setStoryOpen(true)}
          onLaunchStoryEpisode={launchStoryEpisode}
          onStoryTabChange={handleStoryTabChange}
          onGarageCameraPreset={handleGarageCameraPreset}
          onToggleGarageAutoSpin={handleToggleGarageAutoSpin}
          garageLaunching={garageLaunching}
        />
      )}

      {(gameState === 'playing' || gameState === 'paused' || gameState === 'gameover') && hud && (
        <RaceHud
          hud={hud}
          circuitName={config.story ? config.story.venueLabel : activeCircuit.name}
          storySceneBanner={
            config.story
              ? (() => {
                  const epDef = getEpisodeByNumber(config.story.episodeNumber);
                  return {
                    episodeLabel: `Ep ${config.story.episodeNumber}: ${config.story.episodeTitle}`,
                    visualCue: config.story.visualSceneCue,
                    briefingLine: buildCompactGridBriefing(
                      config.story.episodeNumber,
                      config.story.playerUsername
                    ),
                    objectiveText: `Target P${config.story.targetPosition ?? epDef.targetPosition}+`,
                    julianStartPos: getJulianStartPosition(epDef),
                    loyalty: storyState.loyalty,
                    respect: storyState.respect,
                  };
                })()
              : null
          }
          onPause={() => engineRef.current?.togglePause()}
          onReset={() => engineRef.current?.resetPlayerToTrack()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleMusic={handleToggleMusic}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onSkipIntro={() => engineRef.current?.skipPreRaceIntro()}
          onToggleAssists={() => engineRef.current?.toggleAssists()}
          onOpenPhotoMode={handleOpenPhotoMode}
          onTogglePitMenu={() => engineRef.current?.togglePitMenu()}
          onChangePitStrategy={(partial) => engineRef.current?.setPitStrategy(partial)}
          onToggleBoxQueued={() => engineRef.current?.toggleBoxQueued()}
          onTouchInput={(input) => engineRef.current?.setTouchInput(input)}
        />
      )}

      {gameState === 'playing' && activeStoryEp !== null && (
        <StoryRadioHud
          radio={activeRadio}
          choicePrompt={activeChoicePrompt}
          onSelectChoice={handleSelectStoryChoice}
        />
      )}

      {gameState === 'photo' && (
        <PhotoModeOverlay
          settings={photoSettings}
          circuitName={activeCircuit.name}
          speedKmh={hud?.speedKmh ?? 0}
          onChange={handlePhotoChange}
          onApplyPreset={handlePhotoPreset}
          onAutoFocus={handlePhotoAutoFocus}
          onNudgeCamera={(s, v, f) => engineRef.current?.nudgePhotoCamera(s, v, f)}
          onCapture={() => engineRef.current?.capturePhotoScreenshot(activeCircuit.name) ?? null}
          onExit={() => engineRef.current?.exitPhotoMode()}
        />
      )}

      {gameState === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.togglePause()}
          onPhotoMode={handleOpenPhotoMode}
          onRestart={() => {
            resetStoryRuntimeOverlays();
            engineRef.current?.startRace();
          }}
          onTitle={handleReturnToTitle}
        />
      )}

      {gameState === 'gameover' && hud && (
        <FinishModal
          hud={hud}
          circuitName={config.story ? config.story.venueLabel : activeCircuit.name}
          hasNextCircuit={CIRCUITS.length > 1}
          championshipSummary={finishChampSummary}
          storySummary={finishStorySummary}
          onOpenStandings={championship ? () => setStandingsOpen(true) : undefined}
          onOpenStory={activeStoryEp !== null ? () => setStoryOpen(true) : undefined}
          onReplay={() => {
            resetStoryRuntimeOverlays();
            engineRef.current?.startRace();
          }}
          onNextCircuit={handleNextCircuit}
          onTitle={handleReturnToTitle}
        />
      )}

      {standingsOpen && championship && (
        <ChampionshipModal
          season={championship}
          customLiveries={customLiveries}
          onClose={() => setStandingsOpen(false)}
          onRaceRound={handleRaceChampionshipRound}
          onStartNewSeason={handleStartChampionship}
          onResetSeason={handleResetChampionship}
        />
      )}

      {storyOpen && (
        <StoryModal
          story={storyState}
          onClose={() => setStoryOpen(false)}
          onChangeUsername={handleStoryUsernameChange}
          onSelectEpisode={handleSelectStoryEpisode}
          onLaunchEpisode={launchStoryEpisode}
          onResetStory={handleResetStory}
        />
      )}

      <TransitionShutter
        phase={transitionPhase}
        accentColor={launchAccentOverride ?? (activeTeam.id === 'valkyrie' ? activeTeam.accent : activeTeam.primary)}
        circuitName={activeCircuit.name}
      />

      <LoadingScreen
        progress={loadProgress}
        statusLabel={loadStatus}
        circuitName={activeCircuit.name}
        visible={loadingVisible}
      />
    </div>
  );
}
