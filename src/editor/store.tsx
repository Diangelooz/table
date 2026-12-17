import { useCallback, useEffect, useMemo, useReducer } from "react";
import {
  appendAsset,
  applyAudioPatch,
  applyClipPatch,
  applyTextPatch,
  applyVoicePatch,
  clamp,
  makeText,
  projectDuration,
  reorderProject,
  resequenceClips,
  splitProject,
} from "./project";
import type {
  EditorAsset,
  EditorAudio,
  EditorClip,
  EditorPanel,
  EditorProject,
  EditorText,
  EditorVoice,
} from "./types";
import { DEFAULT_CAPTION_STYLE, type CaptionStyleId } from "./textStyles";

const HISTORY_LIMIT = 50;

interface EditorState {
  project: EditorProject | null;
  past: EditorProject[];
  future: EditorProject[];
  playhead: number;
  selectedClipId: string | null;
  selectedTextId: string | null;
  zoom: number;
  snap: boolean;
  timelineHeight: number;
  panel: EditorPanel | null;
}

type Action =
  | { type: "seed"; project: EditorProject | null }
  | { type: "begin-edit" }
  | { type: "patch-clip"; clipId: string; patch: Partial<EditorClip> }
  | { type: "append-assets"; assets: EditorAsset[] }
  | { type: "reorder-clip"; clipId: string; toIndex: number }
  | { type: "split-clip"; at: number }
  | { type: "delete-clip"; clipId: string }
  | { type: "duplicate-clip"; clipId: string }
  | { type: "restore"; project: EditorProject }
  | { type: "replace-captions"; texts: EditorText[] }
  | { type: "add-audio"; audio: EditorAudio }
  | { type: "patch-audio"; patch: Partial<EditorAudio> }
  | { type: "remove-audio" }
  | { type: "patch-voice"; patch: Partial<EditorVoice> }
  | { type: "remove-voice" }
  | { type: "add-text"; at: number; style: CaptionStyleId }
  | { type: "patch-text"; id: string; patch: Partial<EditorText> }
  | { type: "delete-text"; id: string }
  | { type: "select-text"; id: string | null }
  | { type: "playhead"; seconds: number }
  | { type: "select"; clipId: string | null }
  | { type: "zoom"; zoom: number }
  | { type: "snap"; on: boolean }
  | { type: "panel"; panel: EditorPanel | null }
  | { type: "height"; height: number }
  | { type: "undo" }
  | { type: "redo" };

function defaultHeight() {
  if (typeof window === "undefined") return 184;
  // The tool bar under the timeline takes 52px of its own.
  return clamp(Math.round(window.innerHeight * 0.2), 184, 280);
}

function clampPlayhead(seconds: number, project: EditorProject | null) {
  if (!Number.isFinite(seconds)) return 0;
  const end = project ? projectDuration(project) : 0;
  return clamp(seconds, 0, Math.max(0.1, end));
}

function initialState(project: EditorProject | null): EditorState {
  return {
    project,
    past: [],
    future: [],
    playhead: 0,
    selectedClipId: project?.clips[0]?.id ?? null,
    selectedTextId: null,
    zoom: 80,
    snap: true,
    timelineHeight: defaultHeight(),
    panel: null,
  };
}

function pushHistory(state: EditorState): Pick<EditorState, "past" | "future"> {
  if (!state.project) return { past: state.past, future: state.future };
  return {
    past: [...state.past, state.project].slice(-HISTORY_LIMIT),
    future: [],
  };
}

function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case "seed":
      if (action.project === state.project) return state;
      return {
        ...state,
        project: action.project,
        past: [],
        future: [],
        playhead: 0,
        selectedClipId: action.project?.clips[0]?.id ?? null,
        selectedTextId: null,
        panel: null,
      };
    case "begin-edit":
      return { ...state, ...pushHistory(state) };
    case "patch-clip": {
      if (!state.project) return state;
      const clips = state.project.clips.map((clip) =>
        clip.id === action.clipId ? applyClipPatch(clip, action.patch) : clip,
      );
      const project = { ...state.project, clips: resequenceClips(clips) };
      return { ...state, project, playhead: clampPlayhead(state.playhead, project) };
    }
    case "reorder-clip": {
      if (!state.project) return state;
      const project = reorderProject(state.project, action.clipId, action.toIndex);
      if (project === state.project) return state;
      return { ...state, ...pushHistory(state), project };
    }
    case "split-clip": {
      if (!state.project) return state;
      const split = splitProject(state.project, action.at);
      if (!split) return state;
      return {
        ...state,
        ...pushHistory(state),
        project: split.project,
        selectedClipId: split.rightId,
        playhead: clampPlayhead(state.playhead, split.project),
      };
    }
    case "delete-clip": {
      if (!state.project || state.project.clips.length <= 1) return state;
      const index = state.project.clips.findIndex((clip) => clip.id === action.clipId);
      if (index < 0) return state;
      const clips = state.project.clips.filter((clip) => clip.id !== action.clipId);
      const project = { ...state.project, clips: resequenceClips(clips) };
      const next = project.clips[Math.min(index, project.clips.length - 1)];
      return {
        ...state,
        ...pushHistory(state),
        project,
        selectedClipId: next?.id ?? null,
        playhead: clampPlayhead(state.playhead, project),
      };
    }
    case "duplicate-clip": {
      if (!state.project) return state;
      const index = state.project.clips.findIndex((clip) => clip.id === action.clipId);
      if (index < 0) return state;
      const source = state.project.clips[index];
      const copy: EditorClip = {
        ...source,
        id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        look: { ...source.look },
        transition: { ...source.transition },
        transform: { ...source.transform, crop: { ...source.transform.crop } },
        effects: [...source.effects],
        keyframes: [...source.keyframes],
      };
      const clips = [...state.project.clips];
      clips.splice(index + 1, 0, copy);
      return {
        ...state,
        ...pushHistory(state),
        project: { ...state.project, clips: resequenceClips(clips) },
        selectedClipId: copy.id,
      };
    }
    case "restore": {
      const fresh = initialState(action.project);
      return { ...fresh, zoom: state.zoom, timelineHeight: state.timelineHeight, snap: state.snap };
    }
    case "replace-captions": {
      if (!state.project) return state;
      const kept = state.project.texts.filter((text) => !text.auto);
      if (action.texts.length === 0 && kept.length === state.project.texts.length) return state;
      return {
        ...state,
        ...pushHistory(state),
        project: { ...state.project, texts: [...kept, ...action.texts] },
        selectedTextId: null,
      };
    }
    case "add-audio": {
      if (!state.project) return state;
      return {
        ...state,
        ...pushHistory(state),
        project: { ...state.project, audio: applyAudioPatch(action.audio, {}) },
      };
    }
    case "patch-audio": {
      if (!state.project?.audio) return state;
      return {
        ...state,
        project: { ...state.project, audio: applyAudioPatch(state.project.audio, action.patch) },
      };
    }
    case "remove-audio": {
      if (!state.project?.audio) return state;
      return {
        ...state,
        ...pushHistory(state),
        project: { ...state.project, audio: null },
      };
    }
    case "patch-voice": {
      if (!state.project?.voice) return state;
      return {
        ...state,
        project: {
          ...state.project,
          voice: applyVoicePatch(state.project.voice, action.patch),
        },
      };
    }
    case "remove-voice": {
      if (!state.project?.voice) return state;
      return {
        ...state,
        ...pushHistory(state),
        project: { ...state.project, voice: null },
      };
    }
    case "add-text": {
      if (!state.project) return state;
      const text = makeText(state.project, action.at, action.style);
      const project = { ...state.project, texts: [...state.project.texts, text] };
      return { ...state, ...pushHistory(state), project, selectedTextId: text.id };
    }
    case "patch-text": {
      if (!state.project) return state;
      const project = {
        ...state.project,
        texts: state.project.texts.map((text) =>
          text.id === action.id ? applyTextPatch(text, action.patch) : text,
        ),
      };
      return { ...state, project };
    }
    case "delete-text": {
      if (!state.project) return state;
      const texts = state.project.texts.filter((text) => text.id !== action.id);
      if (texts.length === state.project.texts.length) return state;
      return {
        ...state,
        ...pushHistory(state),
        project: { ...state.project, texts },
        selectedTextId: null,
      };
    }
    case "select-text":
      return { ...state, selectedTextId: action.id };
    case "append-assets": {
      if (!state.project || action.assets.length === 0) return state;
      let project = state.project;
      action.assets.forEach((asset) => {
        project = appendAsset(project, asset);
      });
      const firstNew = project.clips[project.clips.length - action.assets.length];
      return {
        ...state,
        ...pushHistory(state),
        project,
        selectedClipId: firstNew?.id ?? state.selectedClipId,
      };
    }
    case "playhead":
      return { ...state, playhead: clampPlayhead(action.seconds, state.project) };
    case "select":
      return { ...state, selectedClipId: action.clipId };
    case "zoom":
      return { ...state, zoom: clamp(action.zoom, 24, 360) };
    case "snap":
      return { ...state, snap: action.on };
    case "panel":
      return { ...state, panel: action.panel };
    case "height":
      return { ...state, timelineHeight: clamp(action.height, 184, Math.round(window.innerHeight * 0.68)) };
    case "undo": {
      if (!state.project || state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        ...state,
        project: previous,
        past: state.past.slice(0, -1),
        future: [state.project, ...state.future].slice(0, HISTORY_LIMIT),
        playhead: clampPlayhead(state.playhead, previous),
        selectedClipId: previous.clips.some((clip) => clip.id === state.selectedClipId)
          ? state.selectedClipId
          : previous.clips[0]?.id ?? null,
        selectedTextId: previous.texts.some((text) => text.id === state.selectedTextId)
          ? state.selectedTextId
          : null,
      };
    }
    case "redo": {
      if (!state.project || state.future.length === 0) return state;
      const next = state.future[0];
      return {
        ...state,
        project: next,
        past: [...state.past, state.project].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        playhead: clampPlayhead(state.playhead, next),
        selectedClipId: next.clips.some((clip) => clip.id === state.selectedClipId)
          ? state.selectedClipId
          : next.clips[0]?.id ?? null,
        selectedTextId: next.texts.some((text) => text.id === state.selectedTextId)
          ? state.selectedTextId
          : null,
      };
    }
    default:
      return state;
  }
}

export interface EditorSession {
  project: EditorProject | null;
  clip: EditorClip | null;
  texts: EditorText[];
  text: EditorText | null;
  audio: EditorAudio | null;
  voice: EditorVoice | null;
  playhead: number;
  zoom: number;
  snap: boolean;
  timelineHeight: number;
  panel: EditorPanel | null;
  selectedClipId: string | null;
  selectedTextId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  setPlayhead(seconds: number): void;
  setZoom(zoom: number): void;
  setSnap(on: boolean): void;
  setTimelineHeight(height: number): void;
  setPanel(panel: EditorPanel | null): void;
  selectClip(clipId: string | null): void;
  beginEdit(): void;
  patchClip(clipId: string, patch: Partial<EditorClip>): void;
  appendAssets(assets: EditorAsset[]): void;
  reorderClip(clipId: string, toIndex: number): void;
  splitClip(at: number): void;
  deleteClip(clipId: string): void;
  duplicateClip(clipId: string): void;
  restore(project: EditorProject): void;
  replaceCaptions(texts: EditorText[]): void;
  addAudio(audio: EditorAudio): void;
  patchAudio(patch: Partial<EditorAudio>): void;
  removeAudio(): void;
  patchVoice(patch: Partial<EditorVoice>): void;
  removeVoice(): void;
  addText(at: number, style?: CaptionStyleId): void;
  patchText(id: string, patch: Partial<EditorText>): void;
  deleteText(id: string): void;
  selectText(id: string | null): void;
  undo(): void;
  redo(): void;
}

/** One store per editing session. The project is the source of truth for the UI. */
export function useEditorSession(seed: EditorProject | null): EditorSession {
  const [state, dispatch] = useReducer(reducer, seed, initialState);

  useEffect(() => {
    dispatch({ type: "seed", project: seed });
  }, [seed]);

  const clip = state.project?.clips.find((item) => item.id === state.selectedClipId) ?? state.project?.clips[0] ?? null;
  const text = state.project?.texts.find((item) => item.id === state.selectedTextId) ?? null;

  const setPlayhead = useCallback((seconds: number) => dispatch({ type: "playhead", seconds }), []);
  const setZoom = useCallback((zoom: number) => dispatch({ type: "zoom", zoom }), []);
  const setSnap = useCallback((on: boolean) => dispatch({ type: "snap", on }), []);
  const setTimelineHeight = useCallback((height: number) => dispatch({ type: "height", height }), []);
  const setPanel = useCallback((panel: EditorPanel | null) => dispatch({ type: "panel", panel }), []);
  const selectClip = useCallback((clipId: string | null) => dispatch({ type: "select", clipId }), []);
  const beginEdit = useCallback(() => dispatch({ type: "begin-edit" }), []);
  const patchClip = useCallback(
    (clipId: string, patch: Partial<EditorClip>) => dispatch({ type: "patch-clip", clipId, patch }),
    [],
  );
  const appendAssets = useCallback((assets: EditorAsset[]) => dispatch({ type: "append-assets", assets }), []);
  const reorderClip = useCallback(
    (clipId: string, toIndex: number) => dispatch({ type: "reorder-clip", clipId, toIndex }),
    [],
  );
  const splitClip = useCallback((at: number) => dispatch({ type: "split-clip", at }), []);
  const deleteClip = useCallback((clipId: string) => dispatch({ type: "delete-clip", clipId }), []);
  const duplicateClip = useCallback(
    (clipId: string) => dispatch({ type: "duplicate-clip", clipId }),
    [],
  );
  const restore = useCallback((project: EditorProject) => dispatch({ type: "restore", project }), []);
  const replaceCaptions = useCallback(
    (texts: EditorText[]) => dispatch({ type: "replace-captions", texts }),
    [],
  );
  const addAudio = useCallback((audio: EditorAudio) => dispatch({ type: "add-audio", audio }), []);
  const patchAudio = useCallback(
    (patch: Partial<EditorAudio>) => dispatch({ type: "patch-audio", patch }),
    [],
  );
  const removeAudio = useCallback(() => dispatch({ type: "remove-audio" }), []);
  const patchVoice = useCallback(
    (patch: Partial<EditorVoice>) => dispatch({ type: "patch-voice", patch }),
    [],
  );
  const removeVoice = useCallback(() => dispatch({ type: "remove-voice" }), []);
  const addText = useCallback(
    (at: number, style: CaptionStyleId = DEFAULT_CAPTION_STYLE) => dispatch({ type: "add-text", at, style }),
    [],
  );
  const patchText = useCallback(
    (id: string, patch: Partial<EditorText>) => dispatch({ type: "patch-text", id, patch }),
    [],
  );
  const deleteText = useCallback((id: string) => dispatch({ type: "delete-text", id }), []);
  const selectText = useCallback((id: string | null) => dispatch({ type: "select-text", id }), []);
  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);

  return useMemo(
    () => ({
      project: state.project,
      clip,
      texts: state.project?.texts ?? [],
      text,
      audio: state.project?.audio ?? null,
      voice: state.project?.voice ?? null,
      playhead: state.playhead,
      zoom: state.zoom,
      snap: state.snap,
      timelineHeight: state.timelineHeight,
      panel: state.panel,
      selectedClipId: state.selectedClipId,
      selectedTextId: state.selectedTextId,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      setPlayhead,
      setZoom,
      setSnap,
      setTimelineHeight,
      setPanel,
      selectClip,
      beginEdit,
      patchClip,
      appendAssets,
      reorderClip,
      splitClip,
      deleteClip,
      duplicateClip,
      restore,
      replaceCaptions,
      addAudio,
      patchAudio,
      removeAudio,
      patchVoice,
      removeVoice,
      addText,
      patchText,
      deleteText,
      selectText,
      undo,
      redo,
    }),
    [
      state,
      clip,
      text,
      setPlayhead,
      setZoom,
      setSnap,
      setTimelineHeight,
      setPanel,
      selectClip,
      beginEdit,
      patchClip,
      appendAssets,
      reorderClip,
      splitClip,
      deleteClip,
      duplicateClip,
      restore,
      replaceCaptions,
      addAudio,
      patchAudio,
      removeAudio,
      patchVoice,
      removeVoice,
      addText,
      patchText,
      deleteText,
      selectText,
      undo,
      redo,
    ],
  );
}
