import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Icon } from "../ui";
import {
  canEditClips,
  renderSequence,
  type SequenceAudio,
  type SequenceOverlay,
  type SequenceSegment,
} from "../lib/clip";
import type { CapturedMedia } from "../screens/Recorder";
import {
  applyTransition,
  boundaryTransition,
  clamp,
  clipAt,
  createProject,
  lookFilter,
  lookIsDefault,
  makeVoice,
  projectDuration,
  sourceTime,
  splitPoint,
  textsAt,
  timecode,
  transitionAt,
} from "./project";
import { assetFromFile, buildFilmstrip, probeAudio, probeVideo } from "./media";
import { Timeline } from "./Timeline";
import {
  CaptionsPanel,
  FiltersPanel,
  MediaPanel,
  PropertiesPanel,
  TextPanel,
  TransitionsPopover,
  TextBar,
  VoicePanel,
} from "./Panels";
import {
  buildCaptions,
  cancelCaptions,
  captionModelLabel,
  captionStatus as captionLabel,
  type CaptionOptions,
} from "./captions";
import { useEditorSession } from "./store";
import { clearDraft, draftSummary, footageKey, loadDraft, savedLabel, saveDraft, type DraftSummary } from "./draft";
import { activeWord, DEFAULT_CAPTION_STYLE, HIGHLIGHT_WORD_COLOR } from "./textStyles";
import type { EditorAsset, EditorClip, EditorProject, EditorText } from "./types";

interface Resolved {
  clip: EditorClip;
  asset: EditorAsset;
  source: number;
  at: number;
}

/** A caption with the word under the playhead picked out. */
function KaraokeText({ item, playhead }: { item: EditorText; playhead: number }) {
  const words = item.text.split(/\s+/).filter(Boolean);
  const active = activeWord(item.text, (playhead - item.start) / Math.max(item.duration, 0.01));
  return (
    <>
      {words.map((word, index) => (
        <span key={index} style={{ color: index === active ? HIGHLIGHT_WORD_COLOR : item.color }}>
          {word}
          {index < words.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

function resolveAt(project: EditorProject, time: number): Resolved | null {
  const total = projectDuration(project);
  const at = clamp(time, 0, Math.max(total, 0));
  const clip = clipAt(project, at);
  if (!clip) return null;
  const asset = project.assets.find((item) => item.id === clip.assetId);
  if (!asset) return null;
  return {
    clip,
    asset,
    source: clamp(sourceTime(clip, at), clip.sourceIn, clip.sourceOut),
    at,
  };
}

/**
 * CapCut-style editing surface for the clip being posted. It owns its own
 * project store and preview element; the recorder hands over the first file
 * and the rest are imported into the library.
 */
export function ClipEditor({
  file,
  preview,
  poster,
  aspect,
  voiceover,
  onCover,
  onUse,
  onBack,
  onRetake,
}: {
  file: File;
  preview: string;
  poster?: string;
  aspect: number;
  /** A voice recorded on the review screen, laid under the whole clip. */
  voiceover?: { url: string; duration: number } | null;
  onCover: (dataUrl: string) => void;
  onUse: (media: CapturedMedia) => void;
  onBack: () => void;
  onRetake: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const textDrag = useRef<{ id: string; pointerId: number; box: DOMRect } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const musicInput = useRef<HTMLInputElement>(null);
  const audioEl = useRef<HTMLAudioElement>(null);
  const voiceEl = useRef<HTMLAudioElement>(null);
  const dipRef = useRef<HTMLSpanElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  const objectUrls = useRef<string[]>([]);
  const pendingStrips = useRef(new Set<string>());
  const activeClipRef = useRef<string | null>(null);
  const playingRef = useRef(false);
  const loopRef = useRef(true);
  const loadToken = useRef(0);
  const primed = useRef(false);
  const cancelExport = useRef(false);
  const projectRef = useRef<EditorProject | null>(null);
  const playheadRef = useRef(0);
  const sourceKey = useRef<string | null>(null);

  const [initialAsset, setInitialAsset] = useState<EditorAsset | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [musicBusy, setMusicBusy] = useState(false);
  const [captionOptions, setCaptionOptions] = useState<CaptionOptions>({
    style: DEFAULT_CAPTION_STYLE,
    quality: "fast",
    language: "en",
    highlight: false,
  });
  const [captionSource, setCaptionSource] = useState<"clip" | "voice">("clip");
  const [captionStatus, setCaptionStatus] = useState<string | null>(null);
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [filmstrips, setFilmstrips] = useState<Record<string, string[]>>({});
  const [saved, setSaved] = useState<DraftSummary | null>(null);
  const [savedChecked, setSavedChecked] = useState(false);
  const [restored, setRestored] = useState(0);
  const [resize, setResize] = useState<{ startY: number; startHeight: number } | null>(null);
  const editable = canEditClips();

  // Read the recorded clip once; imports then add to the same library.
  useEffect(() => {
    let cancelled = false;
    void probeVideo(preview)
      .then((probed) => {
        if (cancelled) return;
        const width = probed.width || 1080;
        const height = probed.height || Math.max(1, Math.round(width / (aspect || 9 / 16)));
        setInitialAsset({
          id: "asset-main",
          name: "Clip 1",
          kind: "video",
          url: preview,
          duration: probed.duration,
          width,
          height,
          thumbnail: probed.thumbnail,
        });
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [preview, aspect]);

  const seed = useMemo(() => {
    if (!initialAsset) return null;
    const project = createProject(initialAsset);
    if (!voiceover) return project;
    // The review screen's voice becomes its own track, so it sits on top of
    // any music the user adds and is mixed in when the clip is used.
    return { ...project, voice: makeVoice(voiceover.url, voiceover.duration) };
  }, [initialAsset, voiceover]);
  const session = useEditorSession(seed);
  const project = session.project;
  const selectedClip = session.clip;
  const total = project ? projectDuration(project) : 0;
  const setPlayhead = session.setPlayhead;
  const setPanel = session.setPanel;
  const selectedTextId = session.selectedTextId;
  projectRef.current = project;
  loopRef.current = loop;
  playheadRef.current = session.playhead;

  useEffect(
    () => () => {
      objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  // Offer the edit saved last time, but only when it was made on this footage.
  useEffect(() => {
    let alive = true;
    sourceKey.current = null;
    setSaved(null);
    setSavedChecked(false);
    void footageKey(file).then(async (key) => {
      const summary = await draftSummary(key);
      if (!alive) return;
      sourceKey.current = key;
      setSaved(summary);
      setSavedChecked(true);
    });
    return () => {
      alive = false;
    };
  }, [file]);

  // Keep a copy as the edit changes. The resume card holds the save only while
  // the clip is still untouched.
  useEffect(() => {
    if (!project || !savedChecked) return;
    if (saved && project === seed) return;
    const key = sourceKey.current;
    if (!key) return;
    const timer = window.setTimeout(() => void saveDraft(project, key), 1200);
    return () => window.clearTimeout(timer);
  }, [project, seed, savedChecked, saved]);

  const resumeSaved = async () => {
    const key = sourceKey.current;
    if (!key) return;
    const draft = await loadDraft(key);
    setSaved(null);
    if (!draft) return;
    objectUrls.current.push(...draft.urls);
    session.restore(draft.project);
    setRestored((count) => count + 1);
  };

  // A caption is placed against the stage, so its bar replaces any open sheet.
  useEffect(() => {
    if (selectedTextId) setPanel(null);
  }, [selectedTextId, setPanel]);

  // Filmstrip frames per asset, built once and reused by every clip.
  useEffect(() => {
    if (!project) return;
    project.assets.forEach((asset) => {
      if (filmstrips[asset.id] || pendingStrips.current.has(asset.id)) return;
      pendingStrips.current.add(asset.id);
      void buildFilmstrip(asset.url, asset.duration)
        .then((frames) => {
          setFilmstrips((previous) =>
            previous[asset.id] ? previous : { ...previous, [asset.id]: frames },
          );
        })
        .catch(() => {
          /* the poster frame still stands in */
        })
        .finally(() => pendingStrips.current.delete(asset.id));
    });
  }, [project, filmstrips]);

  /** Loads the clip that sits at a timeline position into the preview. */
  const load = useCallback(
    async (time: number, autoplay: boolean) => {
      const video = videoRef.current;
      const current = projectRef.current;
      if (!video || !current) return;
      const target = resolveAt(current, time);
      if (!target) return;
      const token = ++loadToken.current;
      // A restored draft can reuse an asset id for a different file, so the
      // URL is part of what tells the preview it must switch.
      const switched =
        video.dataset.asset !== target.asset.id || video.dataset.url !== target.asset.url;

      if (switched) {
        video.dataset.asset = target.asset.id;
        video.dataset.url = target.asset.url;
        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            video.removeEventListener("loadedmetadata", done);
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(done, 4000);
          video.addEventListener("loadedmetadata", done);
          video.src = target.asset.url;
        });
        if (token !== loadToken.current) return;
      }

      video.playbackRate = target.clip.speed;
      video.volume = clamp(target.clip.volume, 0, 1);
      if (switched) {
        // A freshly loaded paused video can stay black until it is seeked, so
        // step a few frames in to force a decoded picture.
        video.currentTime = Math.min(target.clip.sourceOut, target.source + 0.03);
      } else if (Math.abs(video.currentTime - target.source) > 0.01) {
        video.currentTime = target.source;
      }
      activeClipRef.current = target.clip.id;
      setPlayhead(target.at);

      if (autoplay) {
        try {
          await video.play();
        } catch {
          /* autoplay can be blocked; the button still works */
        }
        if (token === loadToken.current) {
          playingRef.current = true;
          setPlaying(true);
        }
        return;
      }
      video.pause();
      playingRef.current = false;
      setPlaying(false);
    },
    [setPlayhead],
  );

  // Bring the first clip in paused at zero, the way an editor opens.
  useEffect(() => {
    if (!project || primed.current) return;
    primed.current = true;
    void load(0, false);
  }, [project, load]);

  // A restored draft brings its own media, so the preview loads again.
  useEffect(() => {
    if (restored === 0) return;
    void load(0, false);
  }, [restored, load]);

  // Crossing a clip boundary moves playback to the next clip, or loops.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const current = projectRef.current;
      if (!video || !current || video.seeking) return;
      const active = current.clips.find((clip) => clip.id === activeClipRef.current);
      if (!active) return;
      if (video.currentTime >= active.sourceOut - 0.03) {
        const index = current.clips.findIndex((clip) => clip.id === active.id);
        const next = current.clips[index + 1];
        if (next) {
          void load(next.start + 0.001, true);
          return;
        }
        if (loopRef.current) {
          void load(0, true);
          return;
        }
        video.pause();
        playingRef.current = false;
        setPlaying(false);
        return;
      }
      setPlayhead(
        active.start + (video.currentTime - active.sourceIn) / Math.max(active.speed, 0.01),
      );
    }, 90);
    return () => window.clearInterval(timer);
  }, [playing, load, setPlayhead]);

  // Playback drives the cut from the video clock, so a fade or flash moves
  // every frame instead of stepping with the timeline's updates.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const video = videoRef.current;
      const current = projectRef.current;
      const dip = dipRef.current;
      const flash = flashRef.current;
      if (video && current && dip && flash) {
        const active = current.clips.find((clip) => clip.id === activeClipRef.current);
        if (active) {
          const at =
            active.start + (video.currentTime - active.sourceIn) / Math.max(active.speed, 0.01);
          const found = transitionAt(current, at);
          dip.style.opacity = found?.type === "fade" ? String(found.strength) : "0";
          flash.style.opacity = found?.type === "flash" ? String(found.strength) : "0";
        }
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing]);

  // Speed and trim changes reach the live preview immediately.
  const activeClip = project?.clips.find((clip) => clip.id === activeClipRef.current) ?? null;
  const activeSpeed = activeClip?.speed ?? 1;
  useEffect(() => {
    const video = videoRef.current;
    if (video) video.playbackRate = activeSpeed;
  }, [activeSpeed]);

  // Volume edits reach the preview as they happen.
  const activeVolume = activeClip?.volume ?? 1;
  useEffect(() => {
    const video = videoRef.current;
    if (video) video.volume = clamp(activeVolume, 0, 1);
  }, [activeVolume]);

  // The music bed follows the playhead, including after a loop or a seek.
  const audioItem = session.audio;
  const voiceItem = session.voice;
  useEffect(() => {
    const el = audioEl.current;
    if (!el || !audioItem) return;
    if (playingRef.current) return;
    // Paused at a spot inside the voice: the music shows the same step back.
    const talking =
      !!voiceItem?.ducking &&
      session.playhead >= voiceItem.start &&
      session.playhead < voiceItem.start + voiceItem.duration;
    el.volume = clamp(audioItem.volume * (talking ? voiceItem.duckLevel ?? 0.25 : 1), 0, 1);
    el.pause();
    const offset = session.playhead - audioItem.start;
    try {
      el.currentTime = offset >= 0 && offset < audioItem.duration ? offset : 0;
    } catch {
      /* metadata is not ready yet; playback syncs it */
    }
  }, [session.playhead, audioItem, voiceItem]);

  // The voice track follows the playhead the same way the music does.
  useEffect(() => {
    const el = voiceEl.current;
    if (!el || !voiceItem) return;
    el.volume = clamp(voiceItem.volume, 0, 1);
    if (playingRef.current) return;
    el.pause();
    const offset = session.playhead - voiceItem.start;
    try {
      el.currentTime = offset >= 0 && offset < voiceItem.duration ? offset : 0;
    } catch {
      /* metadata is not ready yet; playback syncs it */
    }
  }, [session.playhead, voiceItem]);

  useEffect(() => {
    if (!playing || !voiceItem) return;
    const el = voiceEl.current;
    if (!el) return;
    const sync = () => {
      const offset = playheadRef.current - voiceItem.start;
      if (offset < -0.05 || offset >= voiceItem.duration) {
        if (!el.paused) el.pause();
        return;
      }
      if (el.paused) {
        try {
          el.currentTime = Math.max(0, Math.min(offset, voiceItem.duration - 0.05));
        } catch {
          /* the take is not ready yet */
        }
        void el.play().catch(() => {
          /* the clip keeps playing without it */
        });
        return;
      }
      // A late start is pulled back into line, the way the music is.
      if (Math.abs(el.currentTime - offset) > 0.25) {
        try {
          el.currentTime = Math.max(0, Math.min(offset, voiceItem.duration - 0.05));
        } catch {
          /* keep the sound as it is */
        }
      }
    };
    sync();
    const timer = window.setInterval(sync, 120);
    return () => {
      window.clearInterval(timer);
      el.pause();
    };
  }, [playing, voiceItem]);

  // While the clip plays, the music level follows the voice that is heard, so
  // the step back lands with the first word and returns when the voice stops.
  useEffect(() => {
    if (!playing) return;
    const el = audioEl.current;
    if (!el) return;
    const apply = () => {
      const voice = voiceEl.current;
      const heard = !!voice && !voice.paused && voice.currentTime > 0.02;
      const duck = voiceItem?.ducking && heard ? voiceItem.duckLevel ?? 0.25 : 1;
      el.volume = clamp((audioItem?.volume ?? 1) * duck, 0, 1);
    };
    apply();
    const timer = window.setInterval(apply, 120);
    return () => window.clearInterval(timer);
  }, [playing, audioItem, voiceItem]);

  useEffect(() => {
    if (!playing || !audioItem) return;
    const el = audioEl.current;
    if (!el) return;
    const sync = () => {
      const offset = playheadRef.current - audioItem.start;
      if (offset < -0.05 || offset >= audioItem.duration) {
        if (!el.paused) el.pause();
        return;
      }
      if (el.paused) {
        el.currentTime = Math.max(0, offset);
        void el.play().catch(() => {
          /* the next tick tries again */
        });
        return;
      }
      if (Math.abs(el.currentTime - offset) > 0.3) el.currentTime = Math.max(0, offset);
    };
    sync();
    const timer = window.setInterval(sync, 250);
    return () => {
      window.clearInterval(timer);
      el.pause();
    };
  }, [playing, audioItem]);

  useEffect(() => {
    const video = videoRef.current;
    const clip = session.clip;
    if (!video || !clip || clip.id !== activeClipRef.current) return;
    if (video.currentTime < clip.sourceIn - 0.05 || video.currentTime > clip.sourceOut + 0.05) {
      video.currentTime = clip.sourceIn;
    }
  }, [session.clip]);

  // If undo removes the clip the preview was showing, reload at the playhead.
  useEffect(() => {
    if (!project) return;
    if (activeClipRef.current && !project.clips.some((clip) => clip.id === activeClipRef.current)) {
      activeClipRef.current = null;
      void load(session.playhead, false);
    }
  }, [project, session.playhead, load]);

  // Opening Properties or Filters brings that clip onto the stage, so the
  // values on the sheet always describe what is showing.
  const clipSheetOpen = session.panel === "properties" || session.panel === "filters";
  const selectedId = session.selectedClipId;
  useEffect(() => {
    if (!clipSheetOpen || !project || !selectedId) return;
    const clip = project.clips.find((item) => item.id === selectedId);
    if (!clip) return;
    const at = session.playhead;
    if (at < clip.start - 0.001 || at >= clip.start + clip.duration - 0.001) {
      void load(clip.start + 0.001, false);
    }
    // Only when the sheet opens or the selection changes: scrubbing must not
    // pull the playhead back to the clip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipSheetOpen, selectedId, load]);

  // Opening Transition parks the playhead just before the cut, where the
  // effect is strongest and visible on the stage.
  const transitionsOpen = session.panel === "transitions";
  useEffect(() => {
    if (!transitionsOpen || !project || !selectedId) return;
    const index = project.clips.findIndex((item) => item.id === selectedId);
    const clip = project.clips[index];
    const next = project.clips[index + 1];
    if (!clip || !next) return;
    // Half of the incoming half: the cut sits halfway through its strength, so
    // tapping a preset shows the effect instead of just a frame before it.
    const half = Math.min(0.6, Math.max(0.15, applyTransition(clip.transition).duration / 2));
    const seam = clip.start + clip.duration;
    void load(Math.max(clip.start, seam - half / 2), false);
    // The length slider must not move the playhead while it is dragged.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionsOpen, selectedId, load]);

  // Reordering, splitting or deleting changes which clip sits under the
  // playhead, so show that clip again.
  const clipOrder = project?.clips.map((clip) => clip.id).join("|") ?? "";
  useEffect(() => {
    if (!primed.current) return;
    void load(session.playhead, false);
    // The playhead is read when the order changes, not on every move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipOrder, load]);

  const seekTo = (time: number) => {
    void load(time, false);
  };

  const runCaptions = async () => {
    if (!project || captionStatus) return;
    setCaptionError(null);
    setCaptionStatus("Starting…");
    const model = captionModelLabel(captionOptions.quality, captionOptions.language);
    try {
      const texts = await buildCaptions(
        project,
        captionOptions,
        (step) => setCaptionStatus(captionLabel(step, model)),
        project.voice ? captionSource : "clip",
      );
      if (texts.length === 0) {
        setCaptionError("No speech was found.");
        return;
      }
      // A new run replaces the captions the last run made.
      session.replaceCaptions(texts);
      setPanel(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Captions could not be made.";
      if (message !== "cancelled") setCaptionError(message);
    } finally {
      setCaptionStatus(null);
    }
  };

  const stopCaptions = () => {
    cancelCaptions();
    setCaptionStatus(null);
    setCaptionError(null);
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (playingRef.current) {
      video.pause();
      playingRef.current = false;
      setPlaying(false);
      return;
    }
    const start = session.playhead >= total - 0.05 ? 0 : session.playhead;
    void load(start, true);
  };

  const stepFrame = (direction: 1 | -1) => {
    const next = clamp(session.playhead + direction / 30, 0, total);
    void load(next, false);
  };

  const toggleFullscreen = () => {
    const element = playerRef.current;
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (element?.requestFullscreen) {
      void element.requestFullscreen().catch(() => video?.webkitEnterFullscreen?.());
      return;
    }
    video?.webkitEnterFullscreen?.();
  };

  // The stage carries the grade of the clip under the playhead: the same
  // filter the export bakes into that clip's frames.
  const shownFilter = project ? lookFilter(clipAt(project, session.playhead)?.look) : "";
  // The cut effect under the playhead, at the strength the export bakes.
  const cut = project ? transitionAt(project, session.playhead) : null;
  const cutFade = cut?.type === "fade" ? cut.strength : 0;
  const cutFlash = cut?.type === "flash" ? cut.strength : 0;

  const captureCover = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const width = 720;
    const height = 1280;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return;
    const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
    const drawWidth = video.videoWidth * scale;
    const drawHeight = video.videoHeight * scale;
    context.filter = shownFilter || "none";
    context.drawImage(video, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    context.filter = "none";
    onCover(canvas.toDataURL("image/jpeg", 0.82));
  };

  const importFiles = async (files: FileList | File[] | null) => {
    if (!files || !project) return;
    const list = Array.from(files).filter(
      (item) => item.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(item.name),
    );
    if (list.length === 0) {
      setError("Choose a video file to import.");
      return;
    }
    setError(null);
    setImporting(true);
    const added: EditorAsset[] = [];
    let failed = 0;
    const startAt = projectDuration(project);
    for (const item of list) {
      try {
        const asset = await assetFromFile(item, project.assets.length + added.length + 1);
        objectUrls.current.push(asset.url);
        added.push(asset);
      } catch {
        failed += 1;
      }
    }
    if (added.length > 0) {
      session.appendAssets(added);
      window.setTimeout(() => {
        void load(startAt + 0.001, false);
      }, 60);
    }
    if (failed > 0) {
      setError(`${failed} ${failed === 1 ? "file" : "files"} could not be imported.`);
    }
    setImporting(false);
  };

  /** Adds a music file as the project's soundtrack, starting at the playhead. */
  const importMusic = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setError(null);
    setMusicBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const duration = await probeAudio(url);
      if (!duration || duration < 0.3) {
        URL.revokeObjectURL(url);
        setError("That file has no readable audio.");
        return;
      }
      objectUrls.current.push(url);
      session.addAudio({
        id: `audio-${Date.now()}`,
        name: file.name.replace(/\.[^.]+$/, "").trim().slice(0, 40) || "Music",
        url,
        duration,
        start: Math.min(session.playhead, Math.max(0, total - 0.5)),
        volume: 0.8,
      });
    } catch {
      URL.revokeObjectURL(url);
      setError("That music could not be opened.");
    } finally {
      setMusicBusy(false);
    }
  };

  const useClip = async () => {
    if (!project || exporting) return;
    const segments: SequenceSegment[] = [];
    project.clips.forEach((clip, index) => {
      const asset = project.assets.find((item) => item.id === clip.assetId);
      if (!asset) return;
      const before = index > 0 ? boundaryTransition(project, index - 1) : null;
      const after = boundaryTransition(project, index);
      segments.push({
        url: asset.url,
        start: clip.sourceIn,
        end: Math.min(clip.sourceOut, asset.duration),
        speed: clip.speed,
        volume: clip.volume,
        filter: lookFilter(clip.look),
        transitionIn: before ?? undefined,
        transitionOut: after ?? undefined,
      });
    });
    if (segments.length === 0) {
      setError("There is nothing to use on the timeline.");
      return;
    }

    const overlays: SequenceOverlay[] = project.texts.map((text) => ({
      text: text.text,
      start: text.start,
      end: text.start + text.duration,
      x: text.x,
      y: text.y,
      size: text.size,
      color: text.color,
      plate: text.plate,
      weight: text.weight ?? 700,
      highlight: text.highlight,
    }));

    // Music and voice are separate tracks in the same mix.
    const tracks: SequenceAudio[] = [];
    if (project.audio) {
      tracks.push({
        url: project.audio.url,
        start: project.audio.start,
        end: Math.min(project.audio.start + project.audio.duration, total),
        volume: project.audio.volume,
        duck: true,
        duckTo: project.voice?.duckLevel ?? 0.25,
      });
    }
    if (project.voice) {
      tracks.push({
        url: project.voice.url,
        start: project.voice.start,
        end: Math.min(project.voice.start + project.voice.duration, total),
        volume: project.voice.volume,
        isVoice: true,
      });
    }

    const only = project.clips.length === 1 ? project.clips[0] : null;
    const main = project.assets[0];
    const untouched =
      overlays.length === 0 &&
      tracks.length === 0 &&
      only !== null &&
      main?.id === "asset-main" &&
      only.sourceIn < 0.05 &&
      only.sourceOut >= main.duration - 0.05 &&
      only.speed === 1 &&
      only.volume === 1 &&
      lookIsDefault(only.look);

    if (untouched) {
      onUse({
        file,
        preview,
        poster,
        kind: "video",
        durationSeconds: Math.max(0.05, total),
      });
      void clearDraft();
      return;
    }

    if (!editable) {
      setError("This browser can't join clips into one file.");
      return;
    }

    setError(null);
    setExporting(true);
    setProgress(0);
    cancelExport.current = false;
    try {
      const edited = await renderSequence(segments, setProgress, overlays, tracks, {
        cancelled: () => cancelExport.current,
      });
      onUse({
        file: edited.file,
        preview: edited.preview,
        poster,
        kind: "video",
        durationSeconds: edited.durationSeconds,
      });
      void clearDraft();
    } catch (err) {
      const message = err instanceof Error ? err.message : "The clip could not be edited.";
      setError(message === "cancelled" ? "Export stopped. Nothing was saved." : message);
    } finally {
      setExporting(false);
      cancelExport.current = false;
    }
  };

  const beginResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    setResize({ startY: event.clientY, startHeight: session.timelineHeight });
  };

  const moveResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!resize) return;
    session.setTimelineHeight(resize.startHeight + (resize.startY - event.clientY));
  };

  const endResize = () => setResize(null);

  /** Captions are placed by dragging them around the stage itself. */
  const beginTextDrag = (event: ReactPointerEvent<HTMLButtonElement>, text: EditorText) => {
    event.preventDefault();
    event.stopPropagation();
    const box = stageRef.current?.getBoundingClientRect();
    if (!box) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    session.selectText(text.id);
    session.beginEdit();
    textDrag.current = { id: text.id, pointerId: event.pointerId, box };
  };

  const moveTextDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = textDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    session.patchText(drag.id, {
      x: clamp((event.clientX - drag.box.left) / drag.box.width, 0.04, 0.96),
      y: clamp((event.clientY - drag.box.top) / drag.box.height, 0.05, 0.95),
    });
  };

  const endTextDrag = () => {
    textDrag.current = null;
  };

  const selectedAsset =
    project?.assets.find((asset) => asset.id === selectedClip?.assetId) ?? null;
  const panelTitle =
    session.panel === "media"
      ? "Media"
      : session.panel === "filters"
        ? "Filters"
        : session.panel === "transitions"
          ? "Transition"
          : session.panel === "text"
            ? "Text"
            : session.panel === "captions"
              ? "Captions"
              : session.panel === "voice"
                ? "Voiceover"
                : "Properties";

  return (
    <div
      className="ed-shell"
      role="dialog"
      aria-label="Clip editor"
      style={{ "--ed-dock-h": `${session.timelineHeight}px` } as CSSProperties}
    >
      <header className="ed-top">
        <button className="ed-icon" onClick={onBack} aria-label="Back to review" title="Back to review">
          <Icon name="back" size={20} />
        </button>
        <span className="ed-title">Edit clip</span>
        <div className="ed-top-actions">
          <button
            className="ed-icon"
            onClick={session.undo}
            disabled={!session.canUndo}
            aria-label="Undo"
            title="Undo"
          >
            <Icon name="undo" size={18} />
          </button>
          <button
            className="ed-icon"
            onClick={session.redo}
            disabled={!session.canRedo}
            aria-label="Redo"
            title="Redo"
          >
            <Icon name="redo" size={18} />
          </button>
          {exporting && (
            <button
              className="ed-icon"
              onClick={() => {
                cancelExport.current = true;
              }}
              aria-label="Cancel export"
              title="Cancel export"
            >
              <Icon name="close" size={18} />
            </button>
          )}
          <button
            className="ed-use"
            onClick={() => void useClip()}
            disabled={exporting || !selectedClip}
            title={exporting ? "Saving. Keep this screen open." : "Use clip"}
          >
            {exporting ? `Saving ${Math.round(progress * 100)}%` : "Use clip"}
          </button>
        </div>
      </header>

      <div className="ed-player" ref={playerRef}>
        <div
          className="ed-stage"
          ref={stageRef}
          onClick={() => {
            // Tapping the picture is a second way out of the transition panel.
            if (session.panel === "transitions") setPanel(null);
          }}
        >
        <video
          ref={videoRef}
          className="ed-video"
          playsInline
          preload="auto"
          style={shownFilter ? { filter: shownFilter } : undefined}
          onPlay={() => {
            playingRef.current = true;
            setPlaying(true);
          }}
          onPause={() => {
            playingRef.current = false;
            setPlaying(false);
          }}
          onTimeUpdate={(event) => {
            if (!playingRef.current) return;
            const video = event.currentTarget;
            const current = projectRef.current;
            const active = current?.clips.find((clip) => clip.id === activeClipRef.current);
            if (!active || !current) return;
            setPlayhead(
              active.start + (video.currentTime - active.sourceIn) / Math.max(active.speed, 0.01),
            );
          }}
          onEnded={() => {
            // The last clip ends with the file itself, before the boundary
            // timer can run, so loop or stop here.
            const current = projectRef.current;
            if (!current) return;
            const active = current.clips.find((clip) => clip.id === activeClipRef.current);
            if (!active) return;
            const index = current.clips.findIndex((clip) => clip.id === active.id);
            const next = current.clips[index + 1];
            if (next) {
              void load(next.start + 0.001, true);
              return;
            }
            if (loopRef.current) {
              void load(0, true);
              return;
            }
            setPlayhead(projectDuration(current));
            playingRef.current = false;
            setPlaying(false);
          }}
        />
          {project &&
            textsAt(project, session.playhead).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`ed-text${item.id === session.selectedTextId ? " on" : ""}`}
                style={{
                  left: `${item.x * 100}%`,
                  top: `${item.y * 100}%`,
                  fontSize: `${item.size * 100}cqh`,
                  fontWeight: item.weight ?? 700,
                  color: item.color,
                  background: item.plate ? "rgba(10, 10, 12, 0.42)" : "transparent",
                }}
                onPointerDown={(event) => beginTextDrag(event, item)}
                onPointerMove={moveTextDrag}
                onPointerUp={endTextDrag}
                onPointerCancel={endTextDrag}
                aria-label={`Text: ${item.text}`}
              >
                {item.highlight ? (
                  <KaraokeText item={item} playhead={session.playhead} />
                ) : (
                  item.text
                )}
              </button>
            ))}
          {saved && project === seed && (
            <div className="ed-draft">
              <span className="ed-draft-copy">
                <strong>Last edit</strong>
                <span>
                  {timecode(saved.duration)} · {savedLabel(saved.savedAt)}
                </span>
              </span>
              <button className="ed-draft-go" onClick={() => void resumeSaved()}>
                Continue
              </button>
              <button
                className="ed-draft-close"
                onClick={() => setSaved(null)}
                aria-label="Start fresh"
                title="Start fresh"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )}
          <span
            ref={dipRef}
            className="ed-cut ed-cut-fade"
            style={{ opacity: cutFade }}
            aria-hidden="true"
          />
          <span
            ref={flashRef}
            className="ed-cut ed-cut-flash"
            style={{ opacity: cutFlash }}
            aria-hidden="true"
          />
        </div>
        {(!project || !selectedAsset) && !error && (
          <span className="ed-loading">{loadFailed ? "This clip could not be opened." : "Preparing clip…"}</span>
        )}
        {exporting && <span className="ed-loading">Keep this screen open.</span>}
        {error && <p className="ed-error">{error}</p>}
      </div>

      {session.text && <TextBar session={session} text={session.text} />}

      <section className="ed-dock" style={{ height: session.timelineHeight }} aria-label="Timeline">
        <div
          className="ed-grip"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize timeline"
          tabIndex={0}
          onPointerDown={beginResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
        >
          <span />
        </div>

        <div className="ed-transport">
          <span className="ed-time">
            {timecode(session.playhead)}
            <em>/ {timecode(total)}</em>
          </span>
          <div className="ed-transport-controls">
            <button
              className="ed-step"
              onClick={() => stepFrame(-1)}
              aria-label="Previous frame"
              title="Previous frame"
            >
              <Icon name="stepBack" size={15} />
            </button>
            <button
              className="ed-play"
              onClick={togglePlay}
              aria-label={playing ? "Pause" : "Play"}
              title={playing ? "Pause" : "Play"}
            >
              <Icon name={playing ? "pause" : "play"} size={17} filled={!playing} />
            </button>
            <button
              className="ed-step"
              onClick={() => stepFrame(1)}
              aria-label="Next frame"
              title="Next frame"
            >
              <Icon name="stepForward" size={15} />
            </button>
          </div>
          <div className="ed-transport-tools">
            <button
              className={`ed-icon${loop ? " on" : ""}`}
              onClick={() => setLoop((value) => !value)}
              aria-pressed={loop}
              aria-label="Loop playback"
              title={loop ? "Loop on" : "Loop off"}
            >
              <Icon name="repost" size={16} />
            </button>
            <button
              className="ed-icon"
              onClick={toggleFullscreen}
              aria-label="Fullscreen preview"
              title="Fullscreen"
            >
              <Icon name="expand" size={16} />
            </button>
          </div>
        </div>

        <div className="ed-editrow">
          <span className="ed-row-tools">
            <button
              className="ed-tool"
              onClick={() => {
                if (selectedClip) session.deleteClip(selectedClip.id);
              }}
              disabled={!project || project.clips.length <= 1 || !selectedClip}
              aria-label="Delete clip"
              title="Delete clip"
            >
              <Icon name="trash" size={16} />
            </button>
            <button
              className="ed-tool"
              onClick={() => {
                if (selectedClip) session.duplicateClip(selectedClip.id);
              }}
              disabled={!project || !selectedClip}
              aria-label="Duplicate clip"
              title="Duplicate clip"
            >
              <Icon name="copy" size={16} />
            </button>
            <button
              className={`ed-tool${session.snap ? " on" : ""}`}
              onClick={() => session.setSnap(!session.snap)}
              aria-pressed={session.snap}
              aria-label={session.snap ? "Snap on" : "Snap off"}
              title={session.snap ? "Snap on" : "Snap off"}
            >
              <Icon name="magnet" size={16} />
            </button>
          </span>
          <span className="ed-zoom">
            <button onClick={() => session.setZoom(session.zoom / 1.35)} aria-label="Zoom out" title="Zoom out">
              −
            </button>
            <b>{Math.round((session.zoom / 80) * 100)}%</b>
            <button onClick={() => session.setZoom(session.zoom * 1.35)} aria-label="Zoom in" title="Zoom in">
              +
            </button>
          </span>
        </div>

        {project ? (
          <Timeline
            session={session}
            assets={project.assets}
            filmstrips={filmstrips}
            poster={poster}
            onSeek={seekTo}
          />
        ) : (
          <p className="ed-panel-note">Preparing clip…</p>
        )}
      </section>

      <nav className="ed-actions" aria-label="Edit tools">
        <button
          className={`ed-action-btn${session.panel === "media" ? " on" : ""}`}
          onClick={() => setPanel(session.panel === "media" ? null : "media")}
          aria-expanded={session.panel === "media"}
        >
          <Icon name="video" size={18} />
          <span>Media</span>
        </button>
        <button
          className={`ed-action-btn${session.panel === "properties" ? " on" : ""}`}
          onClick={() => setPanel(session.panel === "properties" ? null : "properties")}
          aria-expanded={session.panel === "properties"}
        >
          <Icon name="sliders" size={18} />
          <span>Properties</span>
        </button>
        <button
          className={`ed-action-btn${session.panel === "filters" ? " on" : ""}`}
          onClick={() => setPanel(session.panel === "filters" ? null : "filters")}
          aria-expanded={session.panel === "filters"}
        >
          <Icon name="filter" size={18} />
          <span>Filters</span>
        </button>
        <button
          className={`ed-action-btn${session.panel === "transitions" ? " on" : ""}`}
          onClick={() => setPanel(session.panel === "transitions" ? null : "transitions")}
          aria-expanded={session.panel === "transitions"}
          disabled={!project}
        >
          <Icon name="transitions" size={18} />
          <span>Transition</span>
        </button>
        <button
          className={`ed-action-btn${session.panel === "captions" ? " on" : ""}`}
          onClick={() => {
            session.selectText(null);
            setPanel(session.panel === "captions" ? null : "captions");
          }}
          aria-expanded={session.panel === "captions"}
          disabled={!project}
          aria-label="Captions"
          title="Captions"
        >
          <Icon name="sparkle" size={18} />
          <span>Captions</span>
        </button>
        <button
          className={`ed-action-btn${session.panel === "text" ? " on" : ""}`}
          onClick={() => {
            session.selectText(null);
            setPanel(session.panel === "text" ? null : "text");
          }}
          aria-expanded={session.panel === "text"}
          disabled={!project}
          aria-label="Text"
          title="Text"
        >
          <Icon name="text" size={18} />
          <span>Text</span>
        </button>
        <button
          className="ed-action-btn"
          onClick={() => {
            setPanel(null);
            session.splitClip(session.playhead);
          }}
          disabled={!project || splitPoint(project, session.playhead) === null}
          aria-label="Split at playhead"
          title="Split at playhead"
        >
          <Icon name="scissors" size={18} />
          <span>Split</span>
        </button>
      </nav>

      <input
        ref={fileInput}
        type="file"
        accept="video/*"
        multiple
        hidden
        onChange={(event) => {
          void importFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />

      <input
        ref={musicInput}
        type="file"
        accept="audio/*"
        hidden
        onChange={(event) => {
          void importMusic(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />

      {project?.audio && (
        <audio ref={audioEl} src={project.audio.url} preload="auto" className="ed-audio-el" />
      )}

      {project?.voice && (
        <audio ref={voiceEl} src={project.voice.url} preload="auto" className="ed-audio-el" />
      )}

      {session.panel === "transitions" && (
        <TransitionsPopover
          session={session}
          filmstrips={filmstrips}
          onClose={() => setPanel(null)}
        />
      )}

      {session.panel && session.panel !== "transitions" && (
        <div className="ed-sheet-wrap">
          <button className="ed-sheet-scrim" onClick={() => setPanel(null)} aria-label="Close panel" />
          <section className="ed-sheet" role="dialog" aria-label={panelTitle}>
            <header className="ed-sheet-head">
              <strong>{panelTitle}</strong>
              <button className="ed-icon" onClick={() => setPanel(null)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </header>
            {session.panel === "media" && project ? (
              <MediaPanel
                assets={project.assets}
                clips={project.clips}
                selectedClipId={session.selectedClipId}
                filmstrips={filmstrips}
                importing={importing}
                onImport={() => fileInput.current?.click()}
                onDrop={(files) => void importFiles(files)}
                onSelectClip={(clipId, start) => {
                  session.selectClip(clipId);
                  void load(start + 0.001, false);
                }}
                audio={project.audio}
                musicBusy={musicBusy}
                playhead={session.playhead}
                total={total}
                onPickMusic={() => musicInput.current?.click()}
                onPatchAudio={(patch) => session.patchAudio(patch)}
                onRemoveAudio={() => session.removeAudio()}
                onBeginEdit={() => session.beginEdit()}
              />
            ) : session.panel === "filters" ? (
              <FiltersPanel session={session} />
            ) : session.panel === "captions" ? (
              <CaptionsPanel
                status={captionStatus}
                error={captionError}
                options={captionOptions}
                onOptions={(next) => setCaptionOptions((previous) => ({ ...previous, ...next }))}
                onCaptions={() => void runCaptions()}
                onCancel={stopCaptions}
                hasVoice={!!project?.voice}
                source={project?.voice ? captionSource : "clip"}
                onSource={setCaptionSource}
              />
            ) : session.panel === "text" ? (
              <TextPanel
                style={captionOptions.style}
                onStyle={(style) => setCaptionOptions((previous) => ({ ...previous, style }))}
                onAdd={() => {
                  session.addText(session.playhead, captionOptions.style);
                  setPanel(null);
                }}
              />
            ) : session.panel === "voice" && project?.voice ? (
              <VoicePanel
                voice={project.voice}
                total={total}
                playhead={session.playhead}
                onBeginEdit={() => session.beginEdit()}
                onPatch={(patch) => session.patchVoice(patch)}
                onRemove={() => {
                  session.removeVoice();
                  setPanel(null);
                }}
              />
            ) : session.panel === "properties" && selectedAsset ? (
              <PropertiesPanel
                session={session}
                asset={selectedAsset}
                poster={poster}
                canEdit={editable}
                onCover={captureCover}
                onRetake={onRetake}
              />
            ) : (
              <p className="ed-panel-note">Select a clip on the timeline first.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
