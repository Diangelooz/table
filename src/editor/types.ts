/** Serializable project model. The UI never stores derived video state here. */

export type EditorAssetKind = "video" | "image";
export type EditorTrackKind = "main" | "overlay" | "audio";
export type EditorPanel =
  | "media"
  | "properties"
  | "filters"
  | "transitions"
  | "text"
  | "captions"
  | "voice";

export interface EditorAsset {
  id: string;
  name: string;
  kind: EditorAssetKind;
  url: string;
  duration: number;
  width: number;
  height: number;
  thumbnail?: string;
}

export interface EditorCrop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface EditorTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  flipX: boolean;
  flipY: boolean;
  crop: EditorCrop;
}

/** Colour grade over one clip: multipliers on its own pixels. */
export interface EditorLook {
  /** Preset id, or "custom" once a slider moves. */
  preset: string;
  brightness: number;
  contrast: number;
  saturation: number;
}

export type EditorTransitionType = "none" | "fade" | "flash";

/** The effect across the cut at the end of a clip, into the next one. */
export interface EditorTransition {
  type: EditorTransitionType;
  /** Total length in timeline seconds, half on each side of the cut. */
  duration: number;
}

export interface EditorClip {
  id: string;
  assetId: string;
  trackId: string;
  /** Timeline position, in seconds. */
  start: number;
  /** Timeline length, after speed is applied. */
  duration: number;
  /** Source in point, in seconds of the original file. */
  sourceIn: number;
  /** Source out point, in seconds of the original file. */
  sourceOut: number;
  speed: number;
  volume: number;
  look: EditorLook;
  transition: EditorTransition;
  transform: EditorTransform;
  effects: string[];
  keyframes: unknown[];
}

export interface EditorTrack {
  id: string;
  kind: EditorTrackKind;
  name: string;
  locked: boolean;
  hidden: boolean;
  muted: boolean;
}

export interface EditorSettings {
  aspect: string;
  width: number;
  height: number;
  fps: number;
}

/** The music bed under the whole timeline. */
export interface EditorAudio {
  id: string;
  name: string;
  url: string;
  /** Length of the music file, in seconds. */
  duration: number;
  /** Timeline position where the music starts, in seconds. */
  start: number;
  /** 0 to 1. */
  volume: number;
}

/** A voice over the clip; it plays on top of the music bed. */
export interface EditorVoice {
  id: string;
  url: string;
  /** Length of the recording, in seconds. */
  duration: number;
  /** Timeline position where the voice starts, in seconds. */
  start: number;
  /** 0 to 1. */
  volume: number;
  /** Full length of the recording, so a trim can be undone. */
  length?: number;
  /** Lower the music while the voice plays. */
  ducking: boolean;
  /** Music level while the voice plays, 0 to 1. Older voice tracks use 0.25. */
  duckLevel?: number;
}

/** A caption drawn over the video, independent of any clip. */
export interface EditorText {
  id: string;
  text: string;
  /** Timeline window, in seconds. */
  start: number;
  duration: number;
  /** Centre of the words on the stage, 0 to 1 of width and height. */
  x: number;
  y: number;
  /** Text height as a fraction of the stage height. */
  size: number;
  color: string;
  /** A soft plate behind the words keeps them readable over food. */
  plate: boolean;
  /** Font weight, 300 to 900. Older captions use 700. */
  weight?: number;
  /** Colour the word being spoken. */
  highlight?: boolean;
  /** Made by an auto caption run, so a new run replaces it. */
  auto?: boolean;
}

export interface EditorProject {
  version: 1;
  id: string;
  name: string;
  assets: EditorAsset[];
  tracks: EditorTrack[];
  clips: EditorClip[];
  texts: EditorText[];
  audio: EditorAudio | null;
  voice: EditorVoice | null;
  settings: EditorSettings;
}
