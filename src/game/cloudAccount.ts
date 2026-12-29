import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AccountProgressPayload,
  sanitizeProgressPayload,
  validateUsernameInput,
} from './accountValidation';

const USERS_COLLECTION = 'users';

export interface CloudUserAccount extends AccountProgressPayload {
  uid: string;
}

export async function fetchCloudAccount(uid: string): Promise<AccountProgressPayload | null> {
  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
    if (!snap.exists()) return null;
    const raw = snap.data() as Partial<AccountProgressPayload>;
    return sanitizeProgressPayload({
      username: typeof raw.username === 'string' ? raw.username : 'Driver',
      records: raw.records,
      customLiveries: raw.customLiveries,
      storyState: raw.storyState,
      championship: raw.championship ?? null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createCloudAccount(
  uid: string,
  payload: AccountProgressPayload
): Promise<AccountProgressPayload> {
  const path = `${USERS_COLLECTION}/${uid}`;
  const clean = sanitizeProgressPayload(payload);
  try {
    await setDoc(doc(db, USERS_COLLECTION, uid), {
      uid,
      username: clean.username,
      records: clean.records,
      customLiveries: clean.customLiveries,
      storyState: clean.storyState,
      championship: clean.championship,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudUsername(
  uid: string,
  rawUsername: string,
  storyState: AccountProgressPayload['storyState']
): Promise<string> {
  const check = validateUsernameInput(rawUsername);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid username.');
  }
  const path = `${USERS_COLLECTION}/${uid}`;
  const cleanStory = sanitizeProgressPayload({
    username: check.value,
    storyState: { ...storyState, playerUsername: check.value },
  }).storyState;
  try {
    await updateDoc(doc(db, USERS_COLLECTION, uid), {
      username: check.value,
      storyState: cleanStory,
      updatedAt: serverTimestamp(),
    });
    return check.value;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudProgress(
  uid: string,
  payload: AccountProgressPayload
): Promise<AccountProgressPayload> {
  const path = `${USERS_COLLECTION}/${uid}`;
  const clean = sanitizeProgressPayload(payload);
  try {
    await updateDoc(doc(db, USERS_COLLECTION, uid), {
      username: clean.username,
      records: clean.records,
      customLiveries: clean.customLiveries,
      storyState: clean.storyState,
      championship: clean.championship,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
