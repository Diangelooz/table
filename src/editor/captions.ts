import type { EditorProject, EditorText } from "./types";
import { styleFields, type CaptionStyleId } from "./textStyles";

/**
 * Captions without a service: a small Whisper model runs in a worker on the
 * phone. Nothing is uploaded and no key is needed.
 */
const SAMPLE_RATE = 16000;
const MAX_SECONDS = 120;

export type CaptionStep =
  | { stage: "audio"; clip: number; clips: number }
  | { stage: "model"; clip: number; clips: number; fraction: number }
  | { stage: "listen"; clip: number; clips: number };

export type CaptionQuality = "fast" | "better";

export interface CaptionOptions {
  style: CaptionStyleId;
  quality: CaptionQuality;
  /** "en", another two letter code, or "auto" to let the model decide. */
  language: string;
  /** Colour the word being spoken. */
  highlight: boolean;
}

export const CAPTION_LANGUAGES = [
  { id: "en", label: "English" },
  { id: "auto", label: "Detect" },
  { id: "es", label: "Spanish" },
  { id: "fr", label: "French" },
  { id: "it", label: "Italian" },
  { id: "de", label: "German" },
  { id: "pt", label: "Portuguese" },
];

interface Chunk {
  text: string;
  timestamp: [number, number | null];
}

interface Job {
  resolve: (chunks: Chunk[]) => void;
  reject: (error: Error) => void;
  onFraction: (fraction: number) => void;
}

let worker: Worker | null = null;
let jobId = 0;
let stopped = false;
const pending = new Map<number, Job>();

/** The smaller English models are quick; other languages need the larger set. */
export function captionModel(quality: CaptionQuality, language: string) {
  const size = quality === "better" ? "whisper-base" : "whisper-tiny";
  return language === "en" ? `Xenova/${size}.en` : `Xenova/${size}`;
}

/** Short name for the progress line, e.g. "whisper-tiny.en". */
export function captionModelLabel(quality: CaptionQuality, language: string) {
  return captionModel(quality, language).split("/").pop() ?? "whisper";
}

function getWorker() {
  if (!worker) {
    const next = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
    next.addEventListener("message", (event: MessageEvent) => {
      const data = event.data as
        | { type: "progress"; id: number; fraction: number }
        | { type: "done"; id: number; chunks: Chunk[] }
        | { type: "error"; id: number; message: string }
        | undefined;
      const job = data ? pending.get(data.id) : undefined;
      if (!data || !job) return;
      if (data.type === "progress") {
        job.onFraction(data.fraction);
        return;
      }
      pending.delete(data.id);
      if (data.type === "error") job.reject(new Error(data.message));
      else job.resolve(data.chunks ?? []);
    });
    worker = next;
  }
  return worker;
}

function transcribe(
  audio: Float32Array,
  options: CaptionOptions,
  onFraction: (fraction: number) => void,
): Promise<Chunk[]> {
  return new Promise((resolve, reject) => {
    if (stopped) {
      reject(new Error("cancelled"));
      return;
    }
    const active = getWorker();
    const id = (jobId += 1);
    pending.set(id, { resolve, reject, onFraction });
    // The copy is handed to the worker so the page keeps its audio.
    active.postMessage({
      id,
      audio,
      model: captionModel(options.quality, options.language),
      language: options.language,
    });
  });
}

/** Stops the run now: pending work is dropped and the model work ends. */
export function cancelCaptions() {
  stopped = true;
  pending.forEach((job) => job.reject(new Error("cancelled")));
  pending.clear();
  worker?.terminate();
  worker = null;
}

/** Mono 16 kHz samples of the trimmed part of one clip. */
async function extractAudio(url: string, from: number, to: number): Promise<Float32Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("This clip could not be read.");
  const data = await response.arrayBuffer();
  const context = new OfflineAudioContext({
    numberOfChannels: 1,
    length: 1,
    sampleRate: SAMPLE_RATE,
  });
  let buffer: AudioBuffer;
  try {
    buffer = await context.decodeAudioData(data);
  } catch {
    throw new Error("This clip has no sound to caption.");
  }
  const start = Math.max(0, Math.min(from, buffer.duration));
  const end = Math.max(start + 0.2, Math.min(buffer.duration, to, start + MAX_SECONDS));
  const first = Math.floor(start * SAMPLE_RATE);
  const last = Math.min(Math.floor(end * SAMPLE_RATE), buffer.length);
  return buffer.getChannelData(0).slice(first, Math.max(first + 1, last));
}

/** Short lines read better on a phone than one long sentence. */
function splitLines(text: string, max = 42): string[] {
  const words = text.split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (next.length > max && line) {
      lines.push(line.replace(/[,;:]$/, ""));
      line = word;
      return;
    }
    line = next;
  });
  if (line) lines.push(line);
  return lines;
}

function makeCaptions(
  clip: { start: number; duration: number; speed: number },
  chunk: Chunk,
  index: number,
  options: CaptionOptions,
): EditorText[] {
  const look = styleFields(options.style);
  // The model marks silence and music in brackets; those are not captions.
  const text = chunk.text
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return [];
  const speed = Math.max(clip.speed, 0.01);
  const from = Math.max(clip.start, clip.start + chunk.timestamp[0] / speed);
  const until = Math.min(
    clip.start + clip.duration,
    clip.start + (chunk.timestamp[1] ?? chunk.timestamp[0] + 2) / speed,
  );
  const span = Math.max(0.4, until - from);
  const lines = splitLines(text);
  const letters = lines.reduce((total, line) => total + line.length, 0) || 1;
  let cursor = from;
  return lines.flatMap((line, lineIndex) => {
    const share = span * (line.length / letters);
    const start = cursor;
    const duration = Math.max(0.4, share);
    cursor += share;
    if (start >= clip.start + clip.duration) return [];
    return [
      {
        id: `text-${Date.now().toString(36)}-${index}-${lineIndex}`,
        text: line.slice(0, 140),
        start: Math.round(start * 100) / 100,
        duration: Math.round(Math.min(duration, clip.start + clip.duration - start) * 100) / 100,
        x: 0.5,
        y: look.y ?? 0.8,
        size: look.size ?? 0.05,
        color: look.color ?? "#FFFFFF",
        plate: look.plate ?? true,
        weight: look.weight ?? 700,
        highlight: options.highlight,
        auto: true,
      },
    ];
  });
}

/** One caption per sentence, laid on the timeline where it is spoken. */
export async function buildCaptions(
  project: EditorProject,
  options: CaptionOptions,
  onStep: (step: CaptionStep) => void,
  source: "clip" | "voice" = "clip",
): Promise<EditorText[]> {
  stopped = false;

  // Captions from the voice track: the words are spoken there, so the clip's
  // own sound may have none. The voice starts at its timeline position.
  if (source === "voice" && project.voice) {
    const voice = project.voice;
    onStep({ stage: "audio", clip: 1, clips: 1 });
    const audio = await extractAudio(voice.url, 0, voice.duration);
    if (audio.length < SAMPLE_RATE * 0.2) return [];
    onStep({ stage: "listen", clip: 1, clips: 1 });
    const chunks = await transcribe(audio, options, (fraction) =>
      onStep({ stage: "model", clip: 1, clips: 1, fraction }),
    );
    if (stopped) throw new Error("cancelled");
    const window = { start: voice.start, duration: Math.max(0.2, voice.duration), speed: 1 };
    const captions: EditorText[] = [];
    chunks.forEach((chunk) => {
      captions.push(...makeCaptions(window, chunk, captions.length, options));
    });
    return captions;
  }

  const captions: EditorText[] = [];
  const clips = project.clips;
  for (let index = 0; index < clips.length; index += 1) {
    if (stopped) throw new Error("cancelled");
    const clip = clips[index];
    const asset = project.assets.find((item) => item.id === clip.assetId);
    if (!asset) continue;
    onStep({ stage: "audio", clip: index + 1, clips: clips.length });
    const audio = await extractAudio(asset.url, clip.sourceIn, clip.sourceOut);
    if (audio.length < SAMPLE_RATE * 0.2) continue;
    onStep({ stage: "listen", clip: index + 1, clips: clips.length });
    const chunks = await transcribe(audio, options, (fraction) =>
      onStep({ stage: "model", clip: index + 1, clips: clips.length, fraction }),
    );
    if (stopped) throw new Error("cancelled");
    chunks.forEach((chunk) => {
      captions.push(...makeCaptions(clip, chunk, captions.length, options));
    });
  }
  return captions;
}

export function captionStatus(step: CaptionStep, model: string): string {
  const clip = `clip ${step.clip} of ${step.clips}`;
  if (step.stage === "model") return `Loading ${model} ${Math.round(step.fraction * 100)}%`;
  if (step.stage === "audio") return `Reading ${clip}`;
  return `Listening to ${clip}`;
}
