import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyStoryChoice,
  buildCompactGridBriefing,
  buildEpisodePayload,
  buildFinalLapReaction,
  completeStoryEpisode,
  countWords,
  createInitialStoryState,
  getCompletedEpisodesCount,
  getEpisodeByNumber,
  getEpisodeTickerLabel,
  getJulianStartPosition,
  sanitizeStoryState,
  STORY_CHAPTERS,
  STORY_EPISODES,
} from './storyMode';

test('Apex & Ashes defines 3 chapters and 15 sequential episodes', () => {
  assert.equal(STORY_CHAPTERS.length, 3);
  assert.equal(STORY_EPISODES.length, 15);
  STORY_EPISODES.forEach((ep, idx) => {
    assert.equal(ep.episodeNumber, idx + 1);
    assert.equal(ep.laps, 3);
    assert.ok(['day', 'rain', 'night'].includes(ep.atmosphere));
    assert.equal(ep.choice.options.length, 2);
    assert.ok(ep.visualSceneCue.startsWith('[VISUAL_SCENE]'));
  });
});

test('every live radio popup line and choice reaction is strictly under 16 words', () => {
  const base = createInitialStoryState('KiraV');
  for (const ep of STORY_EPISODES) {
    const payload = buildEpisodePayload(ep.episodeNumber, base, 'PRE_RACE_GRID');
    assert.ok(payload.episode_title.includes(ep.shortTitle));
    assert.ok(payload.visual_scene_cue.startsWith('[VISUAL_SCENE]'));
    assert.equal(payload.player_choice.options.length, 2);

    const lightsOut = payload.live_radio_lines[0];
    assert.ok(
      countWords(lightsOut.text) <= 12,
      `Episode ${ep.episodeNumber} launch radio "${lightsOut.text}" exceeds 12 words`
    );

    for (const line of payload.live_radio_lines) {
      const wc = countWords(line.text);
      assert.ok(
        wc < 16,
        `Episode ${ep.episodeNumber} radio "${line.text}" has ${wc} words (must be < 16)`
      );
    }
    for (const opt of payload.player_choice.options) {
      const wc = countWords(opt.reactionLine);
      assert.ok(
        wc < 16,
        `Episode ${ep.episodeNumber} reaction "${opt.reactionLine}" has ${wc} words (must be < 16)`
      );
    }
  }
});

test('buildEpisodePayload injects exact username or Rook fallback', () => {
  const named = buildEpisodePayload(1, { playerUsername: 'Ishaan', loyalty: 80, respect: 55 });
  assert.ok(named.pre_race_briefing.includes('Ishaan'));
  assert.ok(named.live_radio_lines.some((l) => l.text.includes('Ishaan')));

  const fallback = buildEpisodePayload(1, { playerUsername: '   ', loyalty: 20, respect: 50 });
  assert.ok(fallback.pre_race_briefing.includes('Rook'));
  assert.ok(fallback.pre_race_briefing.includes('drafting replacements'));
});

test('applyStoryChoice clamps stats 0..100 and blocks duplicate stat farming', () => {
  let state = createInitialStoryState('Rook');
  state.loyalty = 95;
  state.respect = 2;

  const { nextState: afterA, option } = applyStoryChoice(state, 1, 'A');
  assert.equal(option.key, 'A');
  assert.equal(afterA.loyalty, 100);
  assert.equal(afterA.respect, 0);
  assert.equal(afterA.episodes[1].choiceKey, 'A');

  // Calling again for same episode must not alter loyalty/respect further
  const { nextState: dup } = applyStoryChoice(afterA, 1, 'B');
  assert.equal(dup.loyalty, 100);
  assert.equal(dup.respect, 0);
});

test('completeStoryEpisode tracks best finish, targetMet, and persists through sanitizer', () => {
  let state = createInitialStoryState('Nova');
  state = completeStoryEpisode(state, 1, 3);
  assert.equal(getCompletedEpisodesCount(state), 1);
  assert.equal(state.episodes[1].completed, true);
  assert.equal(state.episodes[1].targetMet, true);
  assert.equal(state.episodes[1].bestFinish, 3);
  assert.equal(state.selectedEpisode, 2);

  const restored = sanitizeStoryState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.playerUsername, 'Nova');
  assert.equal(getCompletedEpisodesCount(restored), 1);
  assert.equal(restored.episodes[1].bestFinish, 3);
});

test('ticker labels, Julian grid positions, compact grid briefings, and dynamic Lap 3 reactions work cleanly', () => {
  const ep1 = getEpisodeByNumber(1);
  const ep2 = getEpisodeByNumber(2);
  const ep13 = getEpisodeByNumber(13);

  assert.equal(getEpisodeTickerLabel(ep1), 'MELBOURNE · 3 LAPS · RAIN');
  assert.equal(getEpisodeTickerLabel(ep2), 'JEDDAH · 3 LAPS · NIGHT');
  assert.equal(getEpisodeTickerLabel(ep13), 'LAS VEGAS · 3 LAPS · NIGHT');

  for (const ep of STORY_EPISODES) {
    const jPos = getJulianStartPosition(ep);
    assert.ok(jPos >= 1 && jPos <= 8);
    assert.notEqual(jPos, ep.playerGridSlot + 1);
    const brief = buildCompactGridBriefing(ep.episodeNumber, 'Rook');
    const sentenceCount = brief.split(/(?<=[.!?])\s+/).filter(Boolean).length;
    assert.ok(sentenceCount <= 2, `Ep ${ep.episodeNumber} grid briefing has ${sentenceCount} sentences`);
  }

  const reactA = buildFinalLapReaction(1, 'A', 'Kira');
  const reactB = buildFinalLapReaction(1, 'B', 'Kira');
  assert.equal(reactA.speaker, 'MARCUS');
  assert.equal(reactB.speaker, 'JULIAN');
  assert.notEqual(reactA.text, reactB.text);
  assert.ok(reactA.text.includes('Kira'));
  assert.ok(reactB.text.includes('Kira'));
  assert.ok(countWords(reactA.text) < 16);
  assert.ok(countWords(reactB.text) < 16);
});
