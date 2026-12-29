import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CircuitId, RecordsMap, WeatherMode } from './types';
import {
  LEADERBOARD_COLLECTION,
  LEADERBOARD_ENTRIES_SUBCOLLECTION,
  LEADERBOARD_MAX_FETCH,
  LeaderboardEntry,
  sanitizeLeaderboardEntryInput,
} from './leaderboardValidation';

function toMillis(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return null;
}

export async function fetchCircuitLeaderboard(
  circuitId: CircuitId,
  maxEntries = LEADERBOARD_MAX_FETCH
): Promise<LeaderboardEntry[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(maxEntries)));
  const path = `${LEADERBOARD_COLLECTION}/${circuitId}/${LEADERBOARD_ENTRIES_SUBCOLLECTION}`;
  try {
    const q = query(
      collection(db, LEADERBOARD_COLLECTION, circuitId, LEADERBOARD_ENTRIES_SUBCOLLECTION),
      orderBy('bestLapMs', 'asc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    const results: LeaderboardEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const cleaned = sanitizeLeaderboardEntryInput({
        uid: typeof d.uid === 'string' ? d.uid : docSnap.id,
        circuitId,
        username: typeof d.username === 'string' ? d.username : 'Driver',
        bestLapMs: typeof d.bestLapMs === 'number' ? d.bestLapMs : -1,
        teamId: typeof d.teamId === 'string' ? d.teamId : 'rosso',
        weather: d.weather === 'wet' || d.weather === 'overcast' ? d.weather : 'dry',
      });
      if (cleaned) {
        results.push({ ...cleaned, updatedAtMs: toMillis(d.updatedAt) });
      }
    });
    results.sort((a, b) => a.bestLapMs - b.bestLapMs);
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitLeaderboardLap(input: {
  uid: string;
  circuitId: CircuitId;
  username: string;
  bestLapMs: number;
  teamId: string;
  weather: WeatherMode;
}): Promise<boolean> {
  const clean = sanitizeLeaderboardEntryInput(input);
  if (!clean) return false;
  const path = `${LEADERBOARD_COLLECTION}/${clean.circuitId}/${LEADERBOARD_ENTRIES_SUBCOLLECTION}/${clean.uid}`;
  const ref = doc(
    db,
    LEADERBOARD_COLLECTION,
    clean.circuitId,
    LEADERBOARD_ENTRIES_SUBCOLLECTION,
    clean.uid
  );
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const prevLap = existing.data()?.bestLapMs;
      if (typeof prevLap === 'number' && prevLap <= clean.bestLapMs) {
        return false; // Only overwrite when strictly faster
      }
      await updateDoc(ref, {
        username: clean.username,
        bestLapMs: clean.bestLapMs,
        teamId: clean.teamId,
        weather: clean.weather,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    await setDoc(ref, {
      uid: clean.uid,
      circuitId: clean.circuitId,
      username: clean.username,
      bestLapMs: clean.bestLapMs,
      teamId: clean.teamId,
      weather: clean.weather,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Syncs existing personal records to the global leaderboards (e.g. on sign-in or rename).
 * Bounded to at most 8 circuit docs to respect Firestore quota limits.
 */
export async function syncAllRecordsToLeaderboard(
  uid: string,
  username: string,
  records: RecordsMap
): Promise<void> {
  const entries = Object.entries(records).slice(0, 8);
  for (const [cid, rec] of entries) {
    if (!rec) continue;
    try {
      const ref = doc(
        db,
        LEADERBOARD_COLLECTION,
        cid,
        LEADERBOARD_ENTRIES_SUBCOLLECTION,
        uid
      );
      const existing = await getDoc(ref);
      const clean = sanitizeLeaderboardEntryInput({
        uid,
        circuitId: cid as CircuitId,
        username,
        bestLapMs: rec.bestLapMs,
        teamId: rec.teamId,
        weather: rec.weather,
      });
      if (!clean) continue;
      if (existing.exists()) {
        const prev = existing.data();
        const isFaster = typeof prev?.bestLapMs !== 'number' || clean.bestLapMs < prev.bestLapMs;
        const nameChanged = prev?.username !== clean.username;
        if (isFaster) {
          await updateDoc(ref, {
            username: clean.username,
            bestLapMs: clean.bestLapMs,
            teamId: clean.teamId,
            weather: clean.weather,
            updatedAt: serverTimestamp(),
          });
        } else if (nameChanged) {
          await updateDoc(ref, {
            username: clean.username,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(ref, {
          uid: clean.uid,
          circuitId: clean.circuitId,
          username: clean.username,
          bestLapMs: clean.bestLapMs,
          teamId: clean.teamId,
          weather: clean.weather,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore individual circuit sync failure so rest of account stays responsive
    }
  }
}
