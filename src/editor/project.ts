import type {
  EditorAsset,
  EditorAudio,
  EditorClip,
  EditorLook,
  EditorProject,
  EditorText,
  EditorTransform,
  EditorTransition,
  EditorTransitionType,
  EditorVoice,
} from "./types";
import { DEFAULT_CAPTION_STYLE, styleFields, type CaptionStyleId } from "./textStyles";

export const MAIN_TRACK_ID = "track-main";
export const MAIN_CLIP_ID = "clip-main";

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/** Editor clock: two digit minutes and seconds. */
export function timecode(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}

export function aspectLabel(width: number, height: number) {
  if (!width || !height) return "9:16";
  const ratio = width / height;
  const presets: [string, number][] = [
    ["9:16", 9 / 16],
    ["16:9", 16 / 9],
    ["1:1", 1],
    ["4:3", 4 / 3],
    ["3:4", 3 / 4],
    ["21:9", 21 / 9],
  ];
  const match = presets.find(([, value]) => Math.abs(value - ratio) < 0.02);
  return match ? match[0] : `${(ratio * 100).toFixed(0)}:100`;
}

/** Untouched pixels: every grade multiplier at 1. */
export const DEFAULT_LOOK: EditorLook = { preset: "none", brightness: 1, contrast: 1, saturation: 1 };

export interface LookPreset {
  id: string;
  label: string;
  look: Omit<EditorLook, "preset">;
}

/** One-tap grades; the sliders start from these and then fine tune. */
export const LOOK_PRESETS: LookPreset[] = [
  { id: "none", label: "None", look: { brightness: 1, contrast: 1, saturation: 1 } },
  { id: "natural", label: "Natural", look: { brightness: 1.04, contrast: 1.04, saturation: 1.1 } },
  { id: "vivid", label: "Vivid", look: { brightness: 1.08, contrast: 1.16, saturation: 1.45 } },
  { id: "soft", label: "Soft", look: { brightness: 1.07, contrast: 0.9, saturation: 0.94 } },
  { id: "mono", label: "Mono", look: { brightness: 1, contrast: 1.08, saturation: 0 } },
  { id: "night", label: "Night", look: { brightness: 0.9, contrast: 1.14, saturation: 0.9 } },
];

const identityTransform: EditorTransform = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  opacity: 1,
  flipX: false,
  flipY: false,
  crop: { top: 0, right: 0, bottom: 0, left: 0 },
};

export function createProject(asset: EditorAsset): EditorProject {
  const duration = Math.max(0.05, asset.duration);
  return {
    version: 1,
    id: `project-${asset.id}`,
    name: "Clip",
    assets: [asset],
    tracks: [{ id: MAIN_TRACK_ID, kind: "main", name: "Main", locked: false, hidden: false, muted: false }],
    clips: [
      {
        id: MAIN_CLIP_ID,
        assetId: asset.id,
        trackId: MAIN_TRACK_ID,
        start: 0,
        duration,
        sourceIn: 0,
        sourceOut: duration,
        speed: 1,
        volume: 1,
        look: { ...DEFAULT_LOOK },
        transition: { ...DEFAULT_TRANSITION },
        transform: { ...identityTransform, crop: { ...identityTransform.crop } },
        effects: [],
        keyframes: [],
      },
    ],
    texts: [],
    audio: null,
    voice: null,
    settings: {
      aspect: aspectLabel(asset.width, asset.height),
      width: Math.max(1, Math.round(asset.width || 1080)),
      height: Math.max(1, Math.round(asset.height || 1920)),
      fps: 30,
    },
  };
}

/** Keeps a grade inside drawable bounds; the preset label follows the values. */
export function applyLookPatch(look: EditorLook, patch: Partial<EditorLook>): EditorLook {
  const next: EditorLook = { ...look, ...patch };
  next.brightness = clamp(next.brightness, 0.5, 1.6);
  next.contrast = clamp(next.contrast, 0.5, 1.6);
  next.saturation = clamp(next.saturation, 0, 2);
  const match = LOOK_PRESETS.find(
    (preset) =>
      Math.abs(preset.look.brightness - next.brightness) < 0.005 &&
      Math.abs(preset.look.contrast - next.contrast) < 0.005 &&
      Math.abs(preset.look.saturation - next.saturation) < 0.005,
  );
  next.preset = match ? match.id : "custom";
  return next;
}

/** True when the grade leaves the pixels alone. */
export function lookIsDefault(look?: EditorLook | null) {
  if (!look) return true;
  return (
    Math.abs(look.brightness - 1) < 0.005 &&
    Math.abs(look.contrast - 1) < 0.005 &&
    Math.abs(look.saturation - 1) < 0.005
  );
}

/** The CSS filter string the stage and the canvas both use. */
export function lookFilter(look?: EditorLook | null) {
  if (!look || lookIsDefault(look)) return "";
  const round = (value: number) => Math.round(value * 100) / 100;
  return `brightness(${round(look.brightness)}) contrast(${round(look.contrast)}) saturate(${round(look.saturation)})`;
}

/** A hard cut: nothing happens across the join. */
export const DEFAULT_TRANSITION: EditorTransition = { type: "none", duration: 0.6 };

export interface TransitionPreset {
  id: EditorTransitionType;
  label: string;
}

export const TRANSITION_PRESETS: TransitionPreset[] = [
  { id: "none", label: "None" },
  { id: "fade", label: "Fade" },
  { id: "flash", label: "Flash" },
];

/** Keeps a transition a real, drawable length on the tenth of a second. */
export function applyTransition(transition?: EditorTransition | null): EditorTransition {
  const type = TRANSITION_PRESETS.some((preset) => preset.id === transition?.type)
    ? (transition?.type ?? "none")
    : "none";
  return {
    type,
    duration: Math.round(clamp(transition?.duration ?? DEFAULT_TRANSITION.duration, 0.2, 1.5) * 10) / 10,
  };
}

/**
 * The transition across the cut after clip `index`, shortened so each side
 * still fits inside its own clip. Null when that cut is a hard cut.
 */
export function boundaryTransition(
  project: EditorProject,
  index: number,
): { type: Exclude<EditorTransitionType, "none">; duration: number } | null {
  const clip = project.clips[index];
  const next = project.clips[index + 1];
  if (!clip || !next) return null;
  const transition = applyTransition(clip.transition);
  if (transition.type === "none") return null;
  const duration = Math.min(transition.duration, clip.duration, next.duration);
  if (duration < 0.1) return null;
  return { type: transition.type, duration };
}

/**
 * How strong the cut effect is at a timeline position. Zero away from every
 * cut, rising to one exactly on it, so both the stage and the export can use
 * the same numbers.
 */
export function transitionAt(
  project: EditorProject,
  seconds: number,
): { type: Exclude<EditorTransitionType, "none">; strength: number } | null {
  for (let index = 0; index < project.clips.length - 1; index += 1) {
    const boundary = boundaryTransition(project, index);
    if (!boundary) continue;
    const clip = project.clips[index];
    const seam = clip.start + clip.duration;
    const half = boundary.duration / 2;
    if (seconds >= seam - half && seconds < seam) {
      return { type: boundary.type, strength: clamp((seam - seconds) / half, 0, 1) };
    }
    if (seconds >= seam && seconds < seam + half) {
      return { type: boundary.type, strength: clamp(1 - (seconds - seam) / half, 0, 1) };
    }
  }
  return null;
}

export function clipLength(clip: EditorClip) {
  return Math.max(0, (clip.sourceOut - clip.sourceIn) / Math.max(clip.speed, 0.01));
}

/** Merges a patch and keeps the timeline duration in step with trim and speed. */
export function applyClipPatch(clip: EditorClip, patch: Partial<EditorClip>): EditorClip {
  const next: EditorClip = { ...clip, ...patch };
  next.transition = applyTransition(next.transition);
  next.speed = clamp(next.speed, 0.1, 100);
  next.sourceIn = Math.max(0, next.sourceIn);
  next.sourceOut = Math.max(next.sourceIn + 0.05, next.sourceOut);
  next.duration = clipLength(next);
  return next;
}

export function projectDuration(project: EditorProject) {
  return project.clips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0);
}

/** Main-track magnet: clips sit end to end with no gaps. */
export function resequenceClips(clips: EditorClip[]): EditorClip[] {
  let cursor = 0;
  return clips.map((clip) => {
    const next = { ...clip, start: cursor };
    cursor += clip.duration;
    return next;
  });
}

/** Adds an asset and appends its clip to the main track. */
export function appendAsset(project: EditorProject, asset: EditorAsset): EditorProject {
  const clip: EditorClip = {
    id: `clip-${asset.id}`,
    assetId: asset.id,
    trackId: MAIN_TRACK_ID,
    start: 0,
    duration: asset.duration,
    sourceIn: 0,
    sourceOut: asset.duration,
    speed: 1,
    volume: 1,
    look: { ...DEFAULT_LOOK },
    transition: { ...DEFAULT_TRANSITION },
    transform: { ...identityTransform, crop: { ...identityTransform.crop } },
    effects: [],
    keyframes: [],
  };
  return {
    ...project,
    assets: [...project.assets, asset],
    clips: resequenceClips([...project.clips, clip]),
  };
}

/** Timeline position of a clip's source time. */
export function timelineTime(clip: EditorClip, sourceSeconds: number) {
  return clip.start + (sourceSeconds - clip.sourceIn) / Math.max(clip.speed, 0.01);
}

/** Source position shown at a timeline time. */
export function sourceTime(clip: EditorClip, projectSeconds: number) {
  return clip.sourceIn + (projectSeconds - clip.start) * Math.max(clip.speed, 0.01);
}

export function clipAt(project: EditorProject, seconds: number) {
  if (project.clips.length === 0) return null;
  return (
    project.clips.find((clip) => seconds >= clip.start && seconds < clip.start + clip.duration) ??
    project.clips[project.clips.length - 1]
  );
}

/** Where the playhead can cut a clip, at least one frame from either edge. */
export function splitPoint(project: EditorProject, seconds: number) {
  const clip = clipAt(project, seconds);
  if (!clip) return null;
  const frame = 1 / Math.max(1, project.settings.fps || 30);
  const offset = seconds - clip.start;
  if (offset < frame || offset > clip.duration - frame) return null;
  return {
    clip,
    index: project.clips.findIndex((item) => item.id === clip.id),
    offset,
    source: clip.sourceIn + offset * clip.speed,
  };
}

/** Splits the clip under the playhead into two clips that share its asset. */
export function splitProject(
  project: EditorProject,
  seconds: number,
): { project: EditorProject; rightId: string } | null {
  const point = splitPoint(project, seconds);
  if (!point) return null;
  const { clip, index, offset, source } = point;
  const left: EditorClip = { ...clip, sourceOut: source, duration: offset };
  const right: EditorClip = {
    ...clip,
    id: `${clip.id}-split-${Date.now().toString(36)}`,
    start: 0,
    sourceIn: source,
    duration: Math.max(0.05, clip.duration - offset),
  };
  const clips = [...project.clips];
  clips.splice(index, 1, left, right);
  return { project: { ...project, clips: resequenceClips(clips) }, rightId: right.id };
}

/** A voice recorded on the review screen: the whole clip, on top of the music. */
export function makeVoice(url: string, duration: number): EditorVoice {
  return {
    id: "voice-review",
    url,
    duration: Math.max(0.1, duration),
    length: Math.max(0.1, duration),
    start: 0,
    volume: 1,
    ducking: false,
    duckLevel: 0.25,
  };
}

/** Keeps a voice track inside the timeline and its level inside 0 to 1. */
export function applyVoicePatch(voice: EditorVoice, patch: Partial<EditorVoice>): EditorVoice {
  const next: EditorVoice = { ...voice, ...patch };
  // A trim cannot grow past the recording itself.
  next.length = Math.max(0.1, next.length ?? next.duration);
  next.duration = clamp(next.duration, 0.3, next.length);
  next.start = Math.max(0, next.start);
  next.volume = clamp(next.volume, 0, 1);
  next.duckLevel = clamp(next.duckLevel ?? 0.25, 0, 1);
  return next;
}

/** Keeps the music bed inside the timeline and its level inside 0 to 1. */
export function applyAudioPatch(audio: EditorAudio, patch: Partial<EditorAudio>): EditorAudio {
  const next: EditorAudio = { ...audio, ...patch };
  next.duration = Math.max(0.1, next.duration);
  next.start = Math.max(0, next.start);
  next.volume = clamp(next.volume, 0, 1);
  return next;
}

/** A new caption at the playhead: three seconds, or whatever is left. */
export function makeText(
  project: EditorProject,
  at: number,
  style: CaptionStyleId = DEFAULT_CAPTION_STYLE,
): EditorText {
  const total = Math.max(projectDuration(project), 0.5);
  const start = clamp(at, 0, Math.max(0, total - 0.5));
  const look = styleFields(style);
  return {
    id: `text-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    text: "Your text",
    start: Math.round(start * 20) / 20,
    duration: Math.min(3, Math.max(0.6, total - start)),
    x: 0.5,
    y: look.y ?? 0.8,
    size: look.size ?? 0.05,
    color: look.color ?? "#FFFFFF",
    plate: look.plate ?? true,
    weight: look.weight ?? 700,
  };
}

/** Keeps a caption's timing, position and colour inside sensible bounds. */
export function applyTextPatch(text: EditorText, patch: Partial<EditorText>): EditorText {
  const next: EditorText = { ...text, ...patch };
  next.text = next.text.slice(0, 140);
  next.start = Math.max(0, next.start);
  next.duration = clamp(next.duration, 0.3, 600);
  next.x = clamp(next.x, 0.02, 0.98);
  next.y = clamp(next.y, 0.04, 0.96);
  next.size = clamp(next.size, 0.03, 0.16);
  next.weight = clamp(Math.round(next.weight ?? 700), 300, 900);
  next.color = /^#[0-9a-fA-F]{6}$/.test(next.color) ? next.color.toUpperCase() : "#FFFFFF";
  return next;
}

/** Captions whose window covers a timeline position. */
export function textsAt(project: EditorProject, seconds: number) {
  return project.texts.filter(
    (text) => seconds >= text.start - 0.001 && seconds < text.start + text.duration,
  );
}

/** Moves one clip to a new position in the main-track order. */
export function reorderProject(project: EditorProject, clipId: string, toIndex: number) {
  const from = project.clips.findIndex((clip) => clip.id === clipId);
  if (from < 0) return project;
  const target = clamp(Math.round(toIndex), 0, project.clips.length - 1);
  if (target === from) return project;
  const clips = [...project.clips];
  const [moved] = clips.splice(from, 1);
  clips.splice(target, 0, moved);
  return { ...project, clips: resequenceClips(clips) };
}
