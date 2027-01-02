import React, { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  CloudRain,
  Code2,
  Copy,
  Flag,
  Moon,
  Play,
  Radio,
  Shield,
  Sun,
  Swords,
  User,
  X,
} from 'lucide-react';
import {
  buildEpisodePayload,
  getChapterMeta,
  getCompletedEpisodesCount,
  getEpisodeByNumber,
  getEpisodeTickerLabel,
  getStoryEndingSummary,
  STORY_ARC_TITLE,
  STORY_CHAPTERS,
  STORY_EPISODES,
  StoryChapterId,
  StoryEpisodeDef,
  StoryState,
} from '../game/storyMode';
import {
  countStoryCompleted,
  V10_STORY_CHAPTER1_TARGET,
  V12_STORY_TOTAL_TARGET,
} from '../game/audioSettings';

interface StoryModalProps {
  story: StoryState;
  onClose: () => void;
  onChangeUsername: (name: string) => void;
  onSelectEpisode: (episodeNumber: number) => void;
  onLaunchEpisode: (episodeNumber: number) => void;
  onResetStory: () => void;
}

function EpisodeWeatherIcon({ episode, className }: { episode: StoryEpisodeDef; className?: string }) {
  if (episode.atmosphere === 'night') return <Moon className={className} />;
  if (episode.atmosphere === 'rain' || episode.weather === 'wet') return <CloudRain className={className} />;
  if (episode.weather === 'overcast') return <Cloud className={className} />;
  return <Sun className={className} />;
}

const RACE_EVENT_PRESETS = [
  'PRE_RACE_GRID',
  'LAP_1_START',
  'OVERTAKE_RIVAL',
  'FINAL_LAP_PRESSURE',
] as const;

export const StoryModal: React.FC<StoryModalProps> = ({
  story,
  onClose,
  onChangeUsername,
  onSelectEpisode,
  onLaunchEpisode,
  onResetStory,
}) => {
  const activeEpisode = getEpisodeByNumber(story.selectedEpisode);
  const [activeChapter, setActiveChapter] = useState<StoryChapterId>(activeEpisode.chapter);
  const [showJson, setShowJson] = useState(false);
  const [jsonEvent, setJsonEvent] = useState<(typeof RACE_EVENT_PRESETS)[number]>('PRE_RACE_GRID');
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const completedCount = getCompletedEpisodesCount(story);
  const allComplete = completedCount === STORY_EPISODES.length;
  const endingSummary = allComplete ? getStoryEndingSummary(story) : null;
  const chapterMeta = getChapterMeta(activeChapter);

  const chapterEpisodes = useMemo(
    () => STORY_EPISODES.filter((ep) => ep.chapter === activeChapter),
    [activeChapter]
  );

  const payload = useMemo(
    () => buildEpisodePayload(activeEpisode.episodeNumber, story, jsonEvent),
    [activeEpisode.episodeNumber, story, jsonEvent]
  );

  const payloadJson = useMemo(() => JSON.stringify(payload, null, 2), [payload]);
  const epProgress = story.episodes[activeEpisode.episodeNumber];

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(payloadJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors inside restricted iframes
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-2.5 sm:p-4 [@media(max-height:520px)]:p-1.5"
      role="dialog"
      aria-label="Apex and Ashes Story Mode"
    >
      <div
        className="w-full max-w-[960px] max-h-[92vh] [@media(max-height:520px)]:max-h-[96vh] rounded-lg border border-[#00e5ff]/35 shadow-[0_24px_70px_rgba(0,0,0,0.82)] flex flex-col overflow-hidden"
        style={{ backgroundColor: '#0a0e16' }}
      >
        {/* Top Electric Cyan Valkyrie Bar */}
        <div
          className="h-[3px] w-full shrink-0"
          style={{
            background: 'linear-gradient(90deg, #00e5ff 0%, #0ea5e9 45%, #14171d 100%)',
          }}
        />

        {/* Header: 2 clean rows normally; collapses into 1 sleek compact row on short landscape phones */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:px-3 border-b border-white/10 flex flex-col [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-between gap-2 [@media(max-height:520px)]:gap-3 shrink-0 bg-[#0d1320]">
          {/* TOP HEADER ROW: left badge, right X on normal screens */}
          <div className="flex items-center justify-between gap-2 w-full [@media(max-height:520px)]:w-auto shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Flag className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
              <span className="font-display font-bold text-[10.5px] sm:text-[11px] uppercase tracking-[0.16em] text-[#00e5ff] whitespace-nowrap">
                VALKYRIE GP · {completedCount}/{STORY_EPISODES.length}
              </span>
              <span className="hidden sm:inline [@media(max-height:520px)]:hidden text-white/25 mx-1">|</span>
              <span className="hidden sm:inline [@media(max-height:520px)]:hidden font-display italic font-bold text-sm text-white uppercase tracking-wider truncate">
                {STORY_ARC_TITLE}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Story Mode"
              className="[@media(max-height:520px)]:hidden w-8 h-8 rounded border border-white/20 hover:border-white/50 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Username & Stats Row (folds cleanly beside badge on short landscape phones) */}
          <div className="flex items-center justify-between [@media(max-height:520px)]:justify-end gap-2 w-full [@media(max-height:520px)]:w-auto flex-nowrap min-w-0">
            <label className="flex items-center gap-1.5 h-8 [@media(max-height:520px)]:h-7 px-2 rounded border border-white/15 bg-black/35 flex-1 min-w-0 max-w-[210px] [@media(max-height:520px)]:max-w-[140px]">
              <User className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
              <input
                type="text"
                value={story.playerUsername}
                maxLength={18}
                aria-label="Player driver username"
                placeholder="Rook"
                onChange={(e) => onChangeUsername(e.target.value)}
                className="w-full min-w-0 bg-transparent text-xs font-display font-bold text-white outline-none placeholder:text-slate-500"
              />
            </label>

            <div className="flex items-center gap-1.5 sm:gap-2.5 h-8 [@media(max-height:520px)]:h-7 px-2 sm:px-2.5 rounded border border-white/12 bg-black/35 shrink-0 flex-nowrap">
              <div className="flex items-center gap-1 whitespace-nowrap">
                <Shield className="w-3 h-3 text-[#00e5ff] shrink-0" />
                <span className="text-[8.5px] sm:text-[9px] uppercase tracking-wider text-slate-400">
                  Loyalty
                </span>
                <span className="font-mono-num text-[11px] font-bold text-white">{story.loyalty}</span>
              </div>
              <div className="w-px h-4 bg-white/15 shrink-0" />
              <div className="flex items-center gap-1 whitespace-nowrap">
                <Swords className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="text-[8.5px] sm:text-[9px] uppercase tracking-wider text-slate-400">
                  Respect
                </span>
                <span className="font-mono-num text-[11px] font-bold text-white">{story.respect}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Story Mode"
              className="hidden [@media(max-height:520px)]:flex w-7 h-7 rounded border border-white/20 hover:border-white/50 items-center justify-center text-slate-200 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Season Ending Banner if all 15 completed */}
        {endingSummary && (
          <div className="px-4 sm:px-5 py-2 border-b border-amber-400/35 bg-amber-500/12 flex items-center justify-between gap-2 shrink-0">
            <div>
              <div className="font-display italic font-bold text-xs uppercase tracking-wider text-amber-300">
                Arc Complete · {endingSummary.title}
              </div>
              <div className="text-[11px] text-slate-200">{endingSummary.description}</div>
            </div>
          </div>
        )}

        {/* Body: Left Chapter & Episode Rail | Right Episode Briefing & JSON Script */}
        <div className="flex-1 overflow-y-auto md:overflow-hidden [@media(max-height:520px)]:overflow-hidden grid grid-cols-1 sm:grid-cols-[248px_1fr] md:grid-cols-[295px_1fr] min-h-0">
          {/* LEFT: 3 Chapters + 5 Episodes */}
          <div className="border-b sm:border-b-0 sm:border-r border-white/10 bg-[#0b1019] p-3 [@media(max-height:520px)]:p-2 flex flex-col gap-2.5 [@media(max-height:520px)]:gap-1.5 md:overflow-y-auto [@media(max-height:520px)]:overflow-y-auto min-h-0">
            <div className="grid grid-cols-3 gap-1">
              {STORY_CHAPTERS.map((ch) => {
                const active = ch.id === activeChapter;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    data-story-chapter={ch.id}
                    onClick={() => setActiveChapter(ch.id)}
                    className={`py-1.5 rounded border text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                      active
                        ? 'bg-white text-slate-950 border-white'
                        : 'bg-white/[0.04] text-slate-300 border-white/10 hover:border-white/30'
                    }`}
                  >
                    Ch. {ch.id}
                  </button>
                );
              })}
            </div>

            <div className="px-1">
              <div className="font-display italic font-bold text-xs uppercase text-white tracking-wider">
                {chapterMeta.title}
              </div>
              <div className="text-[10.5px] text-slate-400">{chapterMeta.subtitle}</div>
            </div>

            {(() => {
              const ch1Done = countStoryCompleted(story, V10_STORY_CHAPTER1_TARGET);
              const totalDone = countStoryCompleted(story, V12_STORY_TOTAL_TARGET);
              const v10Unlocked = ch1Done >= V10_STORY_CHAPTER1_TARGET;
              const v12Unlocked = totalDone >= V12_STORY_TOTAL_TARGET;
              return (
                <div className="grid grid-cols-2 gap-1 px-0.5 text-[9.5px]">
                  <div className={`rounded border px-1.5 py-1 flex items-center justify-between gap-1 ${v10Unlocked ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' : 'border-amber-400/25 bg-amber-500/[0.06] text-amber-200'}`}>
                    <span className="font-display font-bold uppercase">V10</span>
                    <span className="font-mono-num font-bold">{v10Unlocked ? 'OPEN' : `${ch1Done}/${V10_STORY_CHAPTER1_TARGET}`}</span>
                  </div>
                  <div className={`rounded border px-1.5 py-1 flex items-center justify-between gap-1 ${v12Unlocked ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' : 'border-purple-400/25 bg-purple-500/[0.06] text-purple-200'}`}>
                    <span className="font-display font-bold uppercase">V12</span>
                    <span className="font-mono-num font-bold">{v12Unlocked ? 'OPEN' : `${totalDone}/${V12_STORY_TOTAL_TARGET}`}</span>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-col gap-1.5">
              {chapterEpisodes.map((ep) => {
                const rec = story.episodes[ep.episodeNumber];
                const selected = ep.episodeNumber === activeEpisode.episodeNumber;
                return (
                  <button
                    key={ep.episodeNumber}
                    type="button"
                    data-story-ep={ep.episodeNumber}
                    onClick={() => onSelectEpisode(ep.episodeNumber)}
                    className={`w-full text-left px-2.5 py-2 rounded border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      selected
                        ? 'border-[#00e5ff] bg-[#00e5ff]/14'
                        : rec?.completed
                          ? 'border-emerald-400/35 bg-emerald-500/[0.07] hover:border-emerald-400/60'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-num text-[10px] font-bold text-[#00e5ff]">
                          EP {ep.episodeNumber.toString().padStart(2, '0')}
                        </span>
                        <span className="text-[9.5px] text-slate-400 uppercase">{ep.countryCode}</span>
                        {rec?.choiceKey && (
                          <span className="text-[9px] font-mono-num px-1 rounded bg-white/10 text-amber-200">
                            {rec.choiceKey}
                          </span>
                        )}
                      </div>
                      <div className="font-display italic font-bold text-xs text-white truncate">
                        {ep.shortTitle}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <EpisodeWeatherIcon
                        episode={ep}
                        className={`w-3.5 h-3.5 ${
                          ep.atmosphere === 'night'
                            ? 'text-indigo-300'
                            : ep.atmosphere === 'rain'
                              ? 'text-sky-300'
                              : 'text-amber-300'
                        }`}
                      />
                      {rec?.completed && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Active Episode Briefing, Visual Cue, Radio Lines & Optional JSON Script */}
          <div className="min-w-0 p-4 sm:p-5 [@media(max-height:520px)]:p-3 flex flex-col gap-3.5 [@media(max-height:520px)]:gap-2 md:overflow-y-auto [@media(max-height:520px)]:overflow-y-auto min-h-0">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3 [@media(max-height:520px)]:pb-2">
              <div className="min-w-0">
                <div className="text-[10px] font-display font-bold uppercase tracking-[0.16em] text-[#00e5ff]">
                  {getEpisodeTickerLabel(activeEpisode)} · P{activeEpisode.targetPosition}+
                </div>
                <h3 className="font-display italic font-bold text-xl sm:text-2xl [@media(max-height:520px)]:text-lg text-white tracking-wide mt-0.5 leading-tight">
                  {payload.episode_title}
                </h3>
              </div>

              <button
                type="button"
                data-toggle-story-json="true"
                onClick={() => setShowJson((v) => !v)}
                className={`h-8 px-2.5 rounded border text-[10.5px] font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  showJson
                    ? 'border-[#00e5ff] bg-[#00e5ff]/20 text-[#00e5ff]'
                    : 'border-white/20 bg-white/[0.05] text-slate-200 hover:border-white/45'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                JSON Script
              </button>
            </div>

            {showJson ? (
              <div className="flex flex-col gap-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 flex-wrap">
                    {RACE_EVENT_PRESETS.map((ev) => (
                      <button
                        key={ev}
                        type="button"
                        onClick={() => setJsonEvent(ev)}
                        className={`px-2 py-1 rounded border text-[9.5px] font-mono-num uppercase cursor-pointer ${
                          jsonEvent === ev
                            ? 'bg-[#00e5ff] text-slate-950 border-[#00e5ff] font-bold'
                            : 'bg-white/[0.04] text-slate-300 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {ev}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="px-2.5 py-1 rounded border border-white/20 bg-white/[0.08] hover:bg-white/[0.16] text-[10px] font-display font-bold uppercase text-white flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3 h-3" />
                    {copied ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>

                <pre className="rounded border border-white/15 bg-black/60 p-3 text-[11px] font-mono-num text-cyan-100/95 whitespace-pre-wrap break-words max-h-[290px] overflow-y-auto leading-relaxed">
                  {payloadJson}
                </pre>
              </div>
            ) : (
              <>
                {/* [VISUAL_SCENE] Cutscene Cue */}
                <div className="rounded border border-[#00e5ff]/25 bg-[#00e5ff]/[0.06] px-3 py-2 text-[11.5px] text-cyan-100 leading-relaxed">
                  <span className="font-mono-num text-[10px] font-bold text-[#00e5ff] mr-1.5">
                    [VISUAL_SCENE]
                  </span>
                  {payload.visual_scene_cue.replace('[VISUAL_SCENE]', '').trim()}
                </div>

                {/* Marcus Pre-Race Briefing */}
                <div className="rounded border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-display font-bold uppercase tracking-widest text-slate-400 mb-1">
                    <Radio className="w-3 h-3 text-[#00e5ff]" />
                    Marcus · Pre-Race Briefing
                  </div>
                  <p className="text-[12.5px] text-slate-100 leading-relaxed">
                    {payload.pre_race_briefing}
                  </p>
                </div>

                {/* Live Radio Snippets Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {payload.live_radio_lines.slice(0, 2).map((line) => (
                    <div
                      key={line.id}
                      className="rounded border border-white/10 bg-black/35 px-3 py-2"
                    >
                      <div
                        className="text-[9.5px] font-display font-bold uppercase tracking-wider mb-0.5"
                        style={{
                          color:
                            line.speaker === 'MARCUS'
                              ? '#00e5ff'
                              : line.speaker === 'JULIAN'
                                ? '#f59e0b'
                                : '#ef4444',
                        }}
                      >
                        {line.speaker} · {line.trigger.replace('_', ' ')}
                      </div>
                      <div className="text-[11.5px] text-slate-200 leading-snug">
                        “{line.text}”
                      </div>
                    </div>
                  ))}
                </div>

                {/* Tactical Choice Teaser */}
                <div className="rounded border border-white/10 bg-white/[0.02] px-3 py-2 flex flex-col gap-1.5">
                  <div className="text-[10px] font-display font-bold uppercase tracking-wider text-amber-300">
                    Mid-Race Choice · {payload.player_choice.prompt}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {payload.player_choice.options.map((opt) => (
                      <div
                        key={opt.key}
                        className={`rounded border px-2.5 py-1.5 text-[11px] ${
                          epProgress?.choiceKey === opt.key
                            ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-white'
                            : 'border-white/10 bg-black/25 text-slate-300'
                        }`}
                      >
                        <strong className="font-display uppercase tracking-wide text-white">
                          {opt.key}: {opt.label}
                        </strong>
                        <div className="text-[10px] text-slate-400">{opt.detail}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer: Short crisp Status Ticker ("MELBOURNE · 3 LAPS · RAIN") + Actions (single row on short landscape!) */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:px-3 border-t border-white/10 bg-[#0d1320] flex flex-col [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-between gap-2 [@media(max-height:520px)]:gap-3 shrink-0">
          <div
            data-story-footer-ticker="true"
            className="flex items-center justify-between gap-2 text-[10px] font-mono-num font-bold uppercase tracking-[0.14em] text-[#00e5ff] min-w-0"
          >
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <EpisodeWeatherIcon episode={activeEpisode} className="w-3.5 h-3.5 shrink-0" />
              {getEpisodeTickerLabel(activeEpisode)}
            </span>
            <span className="text-slate-400 whitespace-nowrap [@media(max-height:520px)]:hidden">
              TARGET P{activeEpisode.targetPosition}+
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 shrink-0">
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-red-300 font-semibold">Reset?</span>
              <button
                type="button"
                onClick={() => {
                  onResetStory();
                  setConfirmReset(false);
                }}
                className="h-8 px-3 rounded bg-red-600 hover:bg-red-500 text-white text-xs font-display font-bold uppercase cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-8 px-2.5 rounded border border-white/20 text-xs text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-9 [@media(max-height:520px)]:h-8 px-3 rounded border border-white/15 hover:border-red-400/50 text-slate-300 hover:text-red-300 text-xs font-display font-bold uppercase tracking-wider cursor-pointer shrink-0"
            >
              Reset
            </button>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 [@media(max-height:520px)]:h-8 px-3.5 rounded border border-white/20 hover:border-white/45 text-slate-200 font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              data-launch-story-ep="true"
              onClick={() => onLaunchEpisode(activeEpisode.episodeNumber)}
              className="h-9 [@media(max-height:520px)]:h-8 px-4 sm:px-5 rounded bg-[#00e5ff] hover:bg-[#38ecff] text-slate-950 font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-[0_4px_18px_rgba(0,229,255,0.4)] whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950 shrink-0" />
              Race Ep {activeEpisode.episodeNumber}
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};
