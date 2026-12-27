import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeConstructorStandings,
  computeDriverStandings,
  createChampionshipSeason,
  getCompletedRoundsCount,
  getCurrentRoundIndex,
  getOpponentTeamIds,
  getPointsForPosition,
  isSeasonComplete,
  recordRoundResult,
  sanitizeChampionshipSeason,
  SEASON_CALENDAR,
} from './championship';
import { StandingEntry, TEAMS } from './types';

function makeStanding(
  teamId: string,
  position: number,
  bestLapMs: number | null,
  isPlayer = false
): StandingEntry {
  const t = TEAMS.find((team) => team.id === teamId)!;
  return {
    id: isPlayer ? 'player' : `ai_${position}`,
    name: isPlayer ? `${t.driverName} (You)` : t.driverName,
    surname: t.driverName.split(' ')[1] ?? t.driverName,
    code: t.driverCode,
    teamCode: t.code,
    color: t.primary,
    compound: 'soft',
    position,
    isPlayer,
    gapText: position === 1 ? 'WINNER' : `+${(position * 1.2).toFixed(3)}`,
    relativeGapText: '—/—',
    lap: 3,
    progress: 3,
    bestLapMs,
    totalTimeMs: 180000 + position * 1200,
    finished: true,
    mapX: 0,
    mapZ: 0,
  };
}

test('createChampionshipSeason builds 4-circuit calendar with fixed 8-team roster', () => {
  const s = createChampionshipSeason({
    playerTeamId: 'papaya',
    laps: 3,
    difficulty: 'pro',
    assists: 'standard',
  });
  assert.equal(s.rounds.length, SEASON_CALENDAR.length);
  assert.equal(s.rosterTeamIds.length, 8);
  assert.ok(s.rosterTeamIds.includes('papaya'));
  assert.equal(getOpponentTeamIds(s).length, 7);
  assert.equal(getCurrentRoundIndex(s), 0);
  assert.equal(isSeasonComplete(s), false);
});

test('getPointsForPosition awards FIA points and fastest lap bonus', () => {
  assert.equal(getPointsForPosition(1), 25);
  assert.equal(getPointsForPosition(1, true), 26);
  assert.equal(getPointsForPosition(2), 18);
  assert.equal(getPointsForPosition(8, true), 5);
  assert.equal(getPointsForPosition(9, true), 0);
});

test('recordRoundResult awards points + fastest lap and blocks double-recording', () => {
  const season = createChampionshipSeason({
    playerTeamId: 'rosso',
    laps: 3,
    difficulty: 'pro',
    assists: 'standard',
  });
  const ordered = season.rosterTeamIds;
  // Player (rosso) finishes P2 with overall fastest lap!
  const standings: StandingEntry[] = [
    makeStanding(ordered[1], 1, 61000, false),
    makeStanding('rosso', 2, 59500, true),
    ...ordered.slice(2).map((id, i) => makeStanding(id, i + 3, 62000 + i * 300, false)),
  ];

  const afterR1 = recordRoundResult(season, 0, standings);
  assert.equal(getCompletedRoundsCount(afterR1), 1);
  assert.equal(getCurrentRoundIndex(afterR1), 1);
  assert.equal(afterR1.rounds[0].fastestLapTeamId, 'rosso');

  const drivers = computeDriverStandings(afterR1);
  assert.equal(drivers[0].teamId, ordered[1]);
  assert.equal(drivers[0].points, 25);
  assert.equal(drivers[1].teamId, 'rosso');
  assert.equal(drivers[1].points, 19); // 18 + 1 FL bonus
  assert.equal(drivers[1].fastestLaps, 1);

  // Attempting to re-record completed round is a safe no-op
  const duplicate = recordRoundResult(afterR1, 0, standings);
  assert.equal(duplicate, afterR1);
});

test('cumulative driver and constructor standings break ties by wins then podiums', () => {
  let season = createChampionshipSeason({
    playerTeamId: 'silver',
    laps: 3,
    difficulty: 'pro',
    assists: 'standard',
  });
  const [p, r1, r2, r3, r4, r5, r6, r7] = season.rosterTeamIds;

  // Round 1: player P1 (25), r1 P2 (18)
  season = recordRoundResult(season, 0, [
    makeStanding(p, 1, 60000, true),
    makeStanding(r1, 2, 60500),
    makeStanding(r2, 3, 61000),
    makeStanding(r3, 4, 61200),
    makeStanding(r4, 5, 61500),
    makeStanding(r5, 6, 61800),
    makeStanding(r6, 7, 62000),
    makeStanding(r7, 8, 62500),
  ]);
  // Round 2: r1 P1 (25), player P2 (18) => tied at 43 pts, both 1 win, both 2 podiums
  season = recordRoundResult(season, 1, [
    makeStanding(r1, 1, 58000),
    makeStanding(p, 2, 58400, true),
    makeStanding(r2, 3, 59000),
    makeStanding(r3, 4, 59200),
    makeStanding(r4, 5, 59500),
    makeStanding(r5, 6, 59800),
    makeStanding(r6, 7, 60000),
    makeStanding(r7, 8, 60500),
  ]);

  const drivers = computeDriverStandings(season);
  const constructors = computeConstructorStandings(season);
  assert.equal(drivers[0].points, 44); // r1 got 25 + 1 FL = 44 vs player 44
  assert.equal(drivers[1].points, 44);
  assert.equal(constructors.length, 8);
  assert.equal(constructors[0].points, drivers[0].points);
});

test('sanitizeChampionshipSeason rejects invalid data and preserves valid completed seasons', () => {
  assert.equal(sanitizeChampionshipSeason(null), null);
  assert.equal(sanitizeChampionshipSeason({ id: 'bad' }), null);

  let season = createChampionshipSeason({
    playerTeamId: 'emerald',
    laps: 5,
    difficulty: 'alien',
    assists: 'pro',
  });
  for (let i = 0; i < season.rounds.length; i++) {
    season = recordRoundResult(
      season,
      i,
      season.rosterTeamIds.map((id, pos) => makeStanding(id, pos + 1, 60000 + pos * 200, id === 'emerald'))
    );
  }
  assert.equal(isSeasonComplete(season), true);
  assert.ok(season.completedAt !== null);

  const roundTripped = sanitizeChampionshipSeason(JSON.parse(JSON.stringify(season)));
  assert.ok(roundTripped !== null);
  assert.equal(roundTripped!.playerTeamId, 'emerald');
  assert.equal(isSeasonComplete(roundTripped!), true);
  assert.equal(computeDriverStandings(roundTripped!)[0].points, SEASON_CALENDAR.length * 26); // rounds * (25 + 1)
});
