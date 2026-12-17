import type { CapturedMedia, VoiceoverTake } from "../screens/Recorder";

/**
 * A clip filmed or uploaded but not posted yet, kept with its voice take, so a
 * reload or a call that drops the page does not throw the work away.
 */
const DB_NAME = "table-review";
const VERSION = 1;
const STORE = "drafts";
const KEY = "current";

interface StoredVoice {
  blob: Blob;
  duration: number;
}

interface StoredDraft {
  savedAt: number;
  file: Blob;
  poster?: string;
  durationSeconds: number;
  voice?: StoredVoice;
}

export interface ReviewDraftSummary {
  savedAt: number;
  duration: number;
}

export interface ReviewDraftInput {
  file: Blob;
  poster?: string;
  durationSeconds: number;
  voiceover: VoiceoverTake | null;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage is not open."));
  });
}

function read<T>(db: IDBDatabase, key: IDBValidKey): Promise<T | null> {
  return new Promise((resolve) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
    request.onerror = () => resolve(null);
  });
}

function write(db: IDBDatabase, key: IDBValidKey, value: unknown): Promise<void> {
  return new Promise((resolve) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(value, key);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

/** Stores the clip and the take that goes with it. */
export async function saveReviewDraft(input: ReviewDraftInput): Promise<void> {
  try {
    const db = await open();
    const record: StoredDraft = {
      savedAt: Date.now(),
      file: input.file,
      poster: input.poster,
      durationSeconds: Math.max(0, input.durationSeconds),
      voice: input.voiceover
        ? { blob: input.voiceover.blob, duration: input.voiceover.duration }
        : undefined,
    };
    await write(db, KEY, record);
  } catch {
    /* a full disk or a private window must not stop the camera */
  }
}

export async function reviewDraftSummary(): Promise<ReviewDraftSummary | null> {
  try {
    const db = await open();
    const record = await read<StoredDraft>(db, KEY);
    if (!record) return null;
    return { savedAt: record.savedAt, duration: record.durationSeconds };
  } catch {
    return null;
  }
}

/** The saved clip and take, with fresh object URLs for this page. */
export async function loadReviewDraft(): Promise<CapturedMedia | null> {
  try {
    const db = await open();
    const record = await read<StoredDraft>(db, KEY);
    if (!record || !record.file) return null;
    const file = new File([record.file], "table-clip.webm", {
      type: record.file.type || "video/webm",
    });
    const voice = record.voice;
    const voiceover: VoiceoverTake | undefined = voice
      ? {
          url: URL.createObjectURL(voice.blob),
          blob: voice.blob,
          duration: voice.duration,
        }
      : undefined;
    return {
      file,
      preview: URL.createObjectURL(file),
      poster: record.poster,
      kind: "video",
      durationSeconds: record.durationSeconds,
      voiceover,
    };
  } catch {
    return null;
  }
}

export async function clearReviewDraft(): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve) => {
      const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(KEY);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    });
  } catch {
    /* nothing to clear */
  }
}
