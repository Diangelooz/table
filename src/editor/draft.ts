import type { EditorProject } from "./types";
import { projectDuration } from "./project";

/**
 * The edit is kept in the browser so a reload, a call or a closed tab does not
 * throw the work away. Media goes in with it, because object URLs do not
 * survive a reload.
 */
const DB_NAME = "table-editor";
const VERSION = 1;
const DRAFTS = "drafts";
const FILES = "files";
const KEY = "current";
const AUDIO_KEY = "audio";
const VOICE_KEY = "voice";

interface DraftRecord {
  savedAt: number;
  duration: number;
  /** Fingerprint of the footage the edit was made on. */
  sourceKey?: string;
  project: EditorProject;
}

export interface DraftSummary {
  savedAt: number;
  duration: number;
}

export interface LoadedDraft {
  project: EditorProject;
  /** Object URLs made for the restored media, so the caller can free them. */
  urls: string[];
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRAFTS)) db.createObjectStore(DRAFTS);
      if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage is not open."));
  });
}

function read<T>(db: IDBDatabase, store: string, key: IDBValidKey): Promise<T | null> {
  return new Promise((resolve) => {
    const request = db.transaction(store, "readonly").objectStore(store).get(key);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
    request.onerror = () => resolve(null);
  });
}

function write(db: IDBDatabase, store: string, key: IDBValidKey, value: unknown): Promise<void> {
  return new Promise((resolve) => {
    const request = db.transaction(store, "readwrite").objectStore(store).put(value, key);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

function remove(db: IDBDatabase, store: string): Promise<void> {
  return new Promise((resolve) => {
    const request = db.transaction(store, "readwrite").objectStore(store).clear();
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

async function sameHead(a: Blob, b: Blob) {
  if (a.size !== b.size || a.type !== b.type) return false;
  const [left, right] = await Promise.all([
    a.slice(0, 65536).arrayBuffer(),
    b.slice(0, 65536).arrayBuffer(),
  ]);
  const x = new Uint8Array(left);
  const y = new Uint8Array(right);
  if (x.length !== y.length) return false;
  for (let index = 0; index < x.length; index += 1) {
    if (x[index] !== y[index]) return false;
  }
  return true;
}

async function keepBlob(db: IDBDatabase, key: string, url: string) {
  if (!url.startsWith("blob:")) return;
  const blob = await fetch(url)
    .then((response) => response.blob())
    .catch(() => null);
  if (!blob) return;
  const old = await read<Blob>(db, FILES, key);
  // A new clip reuses the same asset id, so replace the old file when it differs.
  if (old && (await sameHead(old, blob))) return;
  await write(db, FILES, key, blob);
}

const SAMPLE = 256 * 1024;

/** A short key for the footage, so an edit only comes back with the clip it was made on. */
export async function footageKey(file: Blob): Promise<string> {
  const fallback = `${file.size}:${file.type}`;
  try {
    const head = new Uint8Array(await file.slice(0, SAMPLE).arrayBuffer());
    const tail = file.size > SAMPLE
      ? new Uint8Array(await file.slice(Math.max(SAMPLE, file.size - SAMPLE)).arrayBuffer())
      : new Uint8Array(0);
    const bytes = new Uint8Array(head.length + tail.length);
    bytes.set(head, 0);
    bytes.set(tail, head.length);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"));
    return `${fallback}:${hex.join("")}`;
  } catch {
    return fallback;
  }
}

/** Stores the current edit and the media it uses. */
export async function saveDraft(project: EditorProject, sourceKey: string) {
  try {
    const db = await open();
    await Promise.all(project.assets.map((asset) => keepBlob(db, asset.id, asset.url)));
    if (project.audio) await keepBlob(db, AUDIO_KEY, project.audio.url);
    if (project.voice) await keepBlob(db, VOICE_KEY, project.voice.url);
    const record: DraftRecord = {
      savedAt: Date.now(),
      duration: projectDuration(project),
      sourceKey,
      project: {
        ...project,
        // Object URLs die with the page, so they are rebuilt from the blobs.
        assets: project.assets.map((asset) => ({ ...asset, url: asset.url.startsWith("blob:") ? "" : asset.url })),
        audio: project.audio
          ? { ...project.audio, url: project.audio.url.startsWith("blob:") ? "" : project.audio.url }
          : null,
        voice: project.voice
          ? { ...project.voice, url: project.voice.url.startsWith("blob:") ? "" : project.voice.url }
          : null,
      },
    };
    await write(db, DRAFTS, KEY, record);
  } catch {
    /* a full disk or a private window must not stop the edit */
  }
}

export async function draftSummary(sourceKey: string): Promise<DraftSummary | null> {
  try {
    const db = await open();
    const record = await read<DraftRecord>(db, DRAFTS, KEY);
    // A saved edit made on other footage is not this clip's last edit.
    if (!record || record.sourceKey !== sourceKey) return null;
    return { savedAt: record.savedAt, duration: record.duration };
  } catch {
    return null;
  }
}

/** The saved edit, with fresh object URLs for its media. */
export async function loadDraft(sourceKey: string): Promise<LoadedDraft | null> {
  try {
    const db = await open();
    const record = await read<DraftRecord>(db, DRAFTS, KEY);
    if (!record || record.sourceKey !== sourceKey) return null;
    const urls: string[] = [];
    const assets = await Promise.all(
      record.project.assets.map(async (asset) => {
        const blob = await read<Blob>(db, FILES, asset.id);
        if (!blob) return asset;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        return { ...asset, url };
      }),
    );
    let audio = record.project.audio;
    if (audio && !audio.url) {
      const blob = await read<Blob>(db, FILES, AUDIO_KEY);
      if (blob) {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        audio = { ...audio, url };
      } else {
        audio = null;
      }
    }
    // Drafts saved before the voice track existed have no voice field.
    let voice = record.project.voice ?? null;
    if (voice && !voice.url) {
      const blob = await read<Blob>(db, FILES, VOICE_KEY);
      if (blob) {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        voice = { ...voice, url };
      } else {
        voice = null;
      }
    }
    if (assets.some((asset) => !asset.url)) return null;
    return { project: { ...record.project, assets, audio, voice }, urls };
  } catch {
    return null;
  }
}

export async function clearDraft() {
  try {
    const db = await open();
    await remove(db, DRAFTS);
    await remove(db, FILES);
  } catch {
    /* nothing to clear */
  }
}

/** Short text for the resume card: "Just now", "2 h ago", "3 d ago". */
export function savedLabel(savedAt: number) {
  const minutes = Math.max(0, Math.round((Date.now() - savedAt) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}
