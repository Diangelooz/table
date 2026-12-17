import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { Icon } from "../ui";
import { useStore } from "../store";
import { ClipEditor } from "../editor/ClipEditor";
import { canEditClips, renderSequence } from "../lib/clip";
import { clearReviewDraft, saveReviewDraft } from "../lib/reviewDraft";

/** A voice recorded over the clip on the review screen. */
export interface VoiceoverTake {
  url: string;
  blob: Blob;
  duration: number;
}

export interface CapturedMedia {
  file: File;
  preview: string;
  poster?: string;
  kind: "video";
  /** Seconds actually recorded, since MediaRecorder blobs report Infinity. */
  durationSeconds: number;
  /** Kept so the editor can add it as an overlay, and a re-open keeps it. */
  voiceover?: VoiceoverTake;
  /**
   * The clip before the voice was mixed in. The editor uses this and the take
   * above, so the voice stays adjustable there.
   */
  original?: { file: File; preview: string; poster?: string; durationSeconds: number };
}

const DURATIONS = [15, 60, 600] as const;
const SPEEDS = [0.5, 1, 2] as const;

// Geometry lives inline so a stale stylesheet can never leave the camera in a box
// with black space around it.
const LAYER: CSSProperties = {
  position: "fixed",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  // Where supported, dvh keeps the controls clear of mobile Safari's bottom bar.
  height: "100dvh",
  zIndex: 400,
  background: "#000",
  overflow: "hidden",
};
const FILL_VIDEO: CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  width: "100%",
  height: "100%",
  objectFit: "cover",
  objectPosition: "center",
  display: "block",
};
const BOTTOM_BAR: CSSProperties = {
  position: "absolute",
  left: 0,
  right: 0,
  bottom: 0,
  padding: "8px 16px calc(12px + env(safe-area-inset-bottom))",
  background: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.5) 60%, rgba(0,0,0,0.72) 100%)",
};
const TOP_BAR: CSSProperties = { position: "absolute", left: 12, right: 12 };

interface Take {
  id: string;
  seconds: number;
}

const RING = { size: 112, radius: 48, stroke: 6 };

function supportedMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  // WebM first: it plays back in every Chromium and Firefox build, while MP4/H.264
  // recording needs a browser build that can also decode it for the review step.
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4;codecs=h264",
    "video/mp4",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

/** True when the page is running inside a preview frame or an app webview. */
function isEmbedded() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function durationLabel(seconds: number) {
  return seconds >= 60 ? `${Math.round(seconds / 60)}m` : `${seconds}s`;
}

function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}


export default function Recorder({
  open,
  onClose,
  onUse,
  onPickLibrary,
  initial,
  resume,
}: {
  open: boolean;
  onClose: () => void;
  onUse: (media: CapturedMedia) => void;
  onPickLibrary: () => void;
  /** A clip already filmed, used when the composer reopens the editor. */
  initial?: CapturedMedia | null;
  /** A clip saved before a reload, opened on the review screen with its take. */
  resume?: CapturedMedia | null;
}) {
  const { prefs } = useStore();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const elapsedRef = useRef(0);
  const totalRef = useRef(0);
  const startRef = useRef<() => void>(() => {});
  const stopRef = useRef<() => void>(() => {});
  const pressRef = useRef<{ start: number; wasRecording: boolean } | null>(null);
  const armRef = useRef<(stream: MediaStream) => void>(() => {});

  const [facing, setFacing] = useState<"user" | "environment">("environment");
  const [flashOn, setFlashOn] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [timer, setTimer] = useState<0 | 3 | 10>(0);
  const [speed, setSpeed] = useState<number>(1);
  const [limit, setLimit] = useState<number>(15);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<"frame" | "denied" | "other" | null>(null);
  const [review, setReview] = useState<{ file: File; preview: string } | null>(null);
  const [poster, setPoster] = useState<string | undefined>();
  const [clipLength, setClipLength] = useState(0);
  const [cameraAspect, setCameraAspect] = useState<number | null>(null);
  const [reviewAspect, setReviewAspect] = useState<number | null>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [layerBox, setLayerBox] = useState({ width: 0, height: 0 });
  const [mode, setMode] = useState<"review" | "editor">("review");
  const captureRef = useRef<HTMLInputElement>(null);

  // Voiceover recorded over the reviewed clip, before the editor opens.
  const reviewVideoRef = useRef<HTMLVideoElement>(null);
  const voicePlayRef = useRef<HTMLAudioElement>(null);
  const voiceRecorder = useRef<MediaRecorder | null>(null);
  const voiceMic = useRef<MediaStream | null>(null);
  const voiceChunks = useRef<Blob[]>([]);
  const voiceStarted = useRef(0);
  const voiceTimer = useRef<number | null>(null);
  const [voiceover, setVoiceover] = useState<VoiceoverTake | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceTime, setVoiceTime] = useState(0);
  const [voiceOriginal, setVoiceOriginal] = useState(true);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [mixing, setMixing] = useState(false);
  const [mixProgress, setMixProgress] = useState(0);
  const touchOnly = typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startStream = useCallback(async () => {
    stopStream();
    setError(null);
    // Forget the previous camera's shape; the new track reports its own.
    setCameraAspect(null);
    setBlocked(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("No camera in this browser. Pick a clip.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing === "user" ? "user" : { ideal: "environment" },
          aspectRatio: { ideal: 9 / 16 },
          width: { ideal: 1080 },
          height: { ideal: 1920 },
          frameRate: { ideal: 30 },
        },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
      setTorchAvailable(Boolean(caps?.torch));
      // Attach the recorder now so the capture mode settles before the first take.
      armRef.current(stream);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        // Tell apart a real denial from a browser that never got to ask.
        let permission: PermissionState | null = null;
        try {
          const status = await navigator.permissions.query({ name: "camera" as PermissionName });
          permission = status.state;
        } catch {
          // Safari has no camera permission query; that is not a denial.
        }
        if (isEmbedded()) {
          setBlocked("frame");
          setError(
            "Preview blocks the camera. Open the site in a browser tab.",
          );
        } else if (permission === "denied") {
          setBlocked("denied");
          setError(
            "Camera is blocked. Allow it for this site, then reload.",
          );
        } else {
          setBlocked("other");
          setError(
            "Camera blocked. Open the site in Safari or Chrome.",
          );
        }
        return;
      }
      setError(
        name === "NotFoundError" || name === "DevicesNotFoundError"
          ? "No camera on this device. Pick a clip."
          : name === "NotReadableError"
            ? "Another app is using the camera. Close it, then try again."
            : "Camera did not start. Pick a clip.",
      );
    }
  }, [facing, stopStream]);

  /** Drops the microphone and any take in progress. */
  const stopVoiceInput = useCallback(() => {
    if (voiceTimer.current !== null) {
      window.clearInterval(voiceTimer.current);
      voiceTimer.current = null;
    }
    const recorder = voiceRecorder.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    voiceRecorder.current = null;
    voiceMic.current?.getTracks().forEach((track) => track.stop());
    voiceMic.current = null;
    setVoiceRecording(false);
    setVoiceTime(0);
  }, []);

  // Opening the panel starts the camera; closing it always releases the lens.
  useEffect(() => {
    if (!open) return;
    setTakes([]);
    totalRef.current = 0;
    elapsedRef.current = 0;
    setElapsed(0);
    setRecording(false);
    setError(null);

    // A clip restored from the review draft: land on the review screen with
    // its take, and leave the lens off.
    if (resume) {
      setReview({ file: resume.file, preview: resume.preview });
      setPoster(resume.poster);
      setClipLength(resume.durationSeconds || 0);
      setVoiceover(resume.voiceover ?? null);
      setMode("review");
      return () => {
        stopVoiceInput();
        stopStream();
      };
    }

    // Reopened from the composer: edit the clip we already have instead of
    // opening the lens again.
    if (initial) {
      setReview({ file: initial.file, preview: initial.preview });
      setPoster(initial.poster);
      setClipLength(initial.durationSeconds || 0);
      setVoiceover(initial.voiceover ?? null);
      // Reopened from the composer: land straight in the editor.
      setMode("editor");
      return () => {
        stopVoiceInput();
        stopStream();
      };
    }

    setReview(null);
    setMode("review");
    setPoster(undefined);
    setVoiceover(null);
    setVoiceOpen(false);
    setVoiceError(null);
    void startStream();
    return () => {
      stopVoiceInput();
      // Leave the panel cleanly: stop any in-flight take and release the lens.
      if (recorderRef.current) {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
        recorderRef.current = null;
      }
      chunksRef.current = [];
      stopStream();
    };
  }, [open, initial, resume, startStream, stopStream, stopVoiceInput]);

  // Measure the full-screen layer so the picture can be sized by hand rather than
  // trusting object-fit with a live camera stream.
  useEffect(() => {
    const element = layerRef.current;
    if (!open || !element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      setLayerBox({ width: rect.width, height: rect.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("orientationchange", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("orientationchange", measure);
    };
  }, [open]);

  // A camera can switch resolution when you flip it or when recording starts,
  // so keep the picture box matched to whatever the track is really sending.
  useEffect(() => {
    if (!open || review) return;
    const video = videoRef.current;
    if (!video) return;
    const sync = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setCameraAspect(video.videoWidth / video.videoHeight);
      }
    };
    sync();
    video.addEventListener("loadedmetadata", sync);
    video.addEventListener("resize", sync);
    video.addEventListener("playing", sync);
    video.addEventListener("canplay", sync);
    const timer = window.setInterval(sync, 1000);
    return () => {
      video.removeEventListener("loadedmetadata", sync);
      video.removeEventListener("resize", sync);
      video.removeEventListener("playing", sync);
      video.removeEventListener("canplay", sync);
      window.clearInterval(timer);
    };
  }, [open, review, facing]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      startRef.current();
      return;
    }
    const id = setTimeout(() => setCountdown((value) => (value === null ? null : value - 1)), 1000);
    return () => clearTimeout(id);
  }, [countdown]);

  useEffect(() => {
    if (!recording) return;
    const started = performance.now();
    const id = setInterval(() => {
      const value = (performance.now() - started) / 1000;
      elapsedRef.current = value;
      setElapsed(value);
      if (totalRef.current + value >= limit) stopRef.current();
    }, 100);
    return () => clearInterval(id);
  }, [recording, limit]);

  const setTorch = async (on: boolean) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as unknown as MediaTrackConstraintSet] });
    } catch {
      setTorchAvailable(false);
      setError("No flash on this camera.");
    }
  };

  const toggleFlash = () => {
    if (!torchAvailable) {
      setError("No flash on this camera.");
      return;
    }
    setFlashOn(!flashOn);
    void setTorch(!flashOn);
  };

  const finishRecording = () => {
    const recorder = recorderRef.current;
    const type = recorder?.mimeType || supportedMimeType() || "video/webm";
    const chunks = chunksRef.current;
    chunksRef.current = [];
    recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
    recorderRef.current = null;
    streamRef.current = null;
    setRecording(false);
    if (chunks.length === 0) {
      setError("Empty clip. Try again.");
      return;
    }
    const blob = new Blob(chunks, { type });
    const extension = type.includes("mp4") ? "mp4" : "webm";
    const file = new File([blob], `table-clip-${Date.now()}.${extension}`, { type });
    setReview({ file, preview: URL.createObjectURL(blob) });
    setMode("review");
    setError(null);
  };

  /** Starts a fresh take, or opens the lens again on the same recording. */
  const beginTake = () => {
    const stream = streamRef.current;
    if (!stream || recording) return;
    if (totalRef.current >= limit - 0.05) {
      setError(`You've used all ${durationLabel(limit)}. Tap Next, or start over.`);
      return;
    }
    const existing = recorderRef.current;
    if (existing) {
      if (existing.state === "paused") {
        existing.resume();
        setRecording(true);
      }
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setError("This browser can't record. Pick a clip.");
      return;
    }
    const type = supportedMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    } catch {
      setError("This browser can't record. Pick a clip.");
      return;
    }
    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = finishRecording;
    recorderRef.current = recorder;
    elapsedRef.current = 0;
    setElapsed(0);
    recorder.start(200);
    setRecording(true);
  };
  startRef.current = beginTake;

  /**
   * Arms the recorder as soon as the lens opens, then pauses it. Phones can switch
   * capture mode when a recorder attaches (different framing/resolution), so doing
   * it up front means what you compose is what gets recorded, and pressing record
   * only resumes instead of renegotiating the camera.
   */
  const armRecorder = (stream: MediaStream) => {
    if (recorderRef.current || typeof MediaRecorder === "undefined") return;
    const type = supportedMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    } catch {
      return;
    }
    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = finishRecording;
    recorderRef.current = recorder;
    try {
      recorder.start(200);
    } catch {
      recorderRef.current = null;
      return;
    }
    try {
      recorder.pause();
    } catch {
      // No pause support: fall back to on-demand recording from the next press.
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        /* already stopped */
      }
      recorderRef.current = null;
      chunksRef.current = [];
    }
  };
  armRef.current = armRecorder;

  /** Ends the current take and parks the recording so the next one joins it. */
  const stopTake = () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    try {
      recorder.pause();
    } catch {
      // No pause support (older browsers): close the recording instead of losing it.
      recorder.stop();
      return;
    }
    const seconds = elapsedRef.current;
    totalRef.current += seconds;
    elapsedRef.current = 0;
    setTakes((list) => [...list, { id: `take-${Date.now()}-${list.length}`, seconds }]);
    setElapsed(0);
    setRecording(false);
  };
  stopRef.current = stopTake;

  const startOver = () => {
    const recorder = recorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        /* already stopped */
      }
      recorderRef.current = null;
    }
    chunksRef.current = [];
    totalRef.current = 0;
    elapsedRef.current = 0;
    setTakes([]);
    setElapsed(0);
    setRecording(false);
    setCountdown(null);
    // Re-attach on the live stream so the next take still joins one recording.
    if (streamRef.current) armRef.current(streamRef.current);
  };

  /** Closes all takes into one clip and hands it to the review step. */
  const finishAll = () => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    setCountdown(null);
    const total = totalRef.current + elapsedRef.current;
    totalRef.current = total;
    elapsedRef.current = total;
    recorder.stop();
  };

  const onRecord = () => {
    if (recording) {
      stopTake();
      return;
    }
    if (countdown !== null) {
      setCountdown(null);
      return;
    }
    if (timer > 0) {
      setCountdown(timer);
      return;
    }
    beginTake();
  };

  /** Press the shutter: a quick tap starts a take, a held press records only while held. */
  const onRecordDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    if (prefs.haptics && navigator.vibrate) navigator.vibrate(12);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    if (countdown !== null) {
      setCountdown(null);
      return;
    }
    pressRef.current = { start: performance.now(), wasRecording: recording };
    if (recording || limitReached) return;
    if (timer > 0) {
      setCountdown(timer);
      return;
    }
    beginTake();
  };

  const onRecordUp = () => {
    const press = pressRef.current;
    pressRef.current = null;
    if (!press) return;
    const held = performance.now() - press.start >= 320;
    if (press.wasRecording || held) stopTake();
  };

  const flip = () => {
    if (recording) return;
    // A paused recording is tied to the old lens, so flipping starts a new session.
    if (takes.length > 0) {
      setError("Start over to switch cameras after filming a take.");
      return;
    }
    setFacing((value) => (value === "user" ? "environment" : "user"));
  };

  const retake = () => {
    setReview(null);
    setPoster(undefined);
    setMode("review");
    setError(null);
    setVoiceover(null);
    void clearReviewDraft();
    startOver();
    void startStream();
  };

  /** Uses the clip as it is, or with the voiceover mixed into it. */
  const finishClip = async () => {
    if (!review || mixing) return;
    const length = Number.isFinite(clipLength) && clipLength > 0 ? clipLength : finiteLength;
    const base: CapturedMedia = {
      file: review.file,
      preview: review.preview,
      poster,
      kind: "video",
      durationSeconds: length,
    };
    if (!voiceover) {
      void clearReviewDraft();
      onUse(base);
      return;
    }
    if (!canEditClips()) {
      setError("This browser can't mix audio.");
      return;
    }
    setError(null);
    setMixing(true);
    setMixProgress(0);
    try {
      const mixed = await renderSequence(
        [
          {
            url: review.preview,
            start: 0,
            end: Math.max(0.1, length),
            speed: 1,
            // "Original sound" off means the clip is silent under the voice.
            volume: voiceOriginal ? 1 : 0,
          },
        ],
        setMixProgress,
        [],
        [
          {
            url: voiceover.url,
            start: 0,
            end: Math.min(voiceover.duration, length),
            volume: 1,
            isVoice: true,
          },
        ],
      );
      const take = voiceover;
      setVoiceover(null);
      void clearReviewDraft();
      onUse({
        ...base,
        file: mixed.file,
        preview: mixed.preview,
        durationSeconds: mixed.durationSeconds,
        voiceover: take,
        // The un-mixed clip goes along, so the editor can change the voice.
        original: {
          file: review.file,
          preview: review.preview,
          poster,
          durationSeconds: length,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voiceover failed.");
    } finally {
      setMixing(false);
    }
  };

  // The saved take plays with the picture, so it can be checked before use.
  // It stays off while the sheet is open, where the clip is being recorded.
  useEffect(() => {
    const video = reviewVideoRef.current;
    const audio = voicePlayRef.current;
    if (!video || !audio || !voiceover || mode !== "review") return;
    const sync = () => {
      if (video.paused || video.ended) {
        if (!audio.paused) audio.pause();
        return;
      }
      if (video.currentTime < 0.2 && audio.currentTime > 0.6) {
        try {
          audio.currentTime = 0;
        } catch {
          /* the take is not ready yet */
        }
      }
      if (audio.paused) {
        void audio.play().catch(() => {
          /* the picture still plays */
        });
      }
      if (Math.abs(audio.currentTime - video.currentTime) > 0.3) {
        const limit =
          Number.isFinite(audio.duration) && audio.duration > 0.2 ? audio.duration - 0.05 : video.currentTime;
        try {
          audio.currentTime = Math.min(video.currentTime, limit);
        } catch {
          /* the take is not ready yet */
        }
      }
    };
    sync();
    const timer = window.setInterval(sync, 200);
    return () => {
      window.clearInterval(timer);
      audio.pause();
    };
  }, [voiceover, voiceOpen, mode]);

  if (!open) return null;

  /**
   * Fills the screen by sizing the element to the video's own aspect ratio and
   * centring it. Browsers that ignore object-fit on a MediaStream then show the
   * picture cropped, never squashed, and it keeps its native sharpness.
   */
  const coverStyle = (aspect: number | null): CSSProperties => {
    if (!aspect || !layerBox.width || !layerBox.height) return FILL_VIDEO;
    const width = Math.max(layerBox.width, layerBox.height * aspect);
    const height = width / aspect;
    return {
      position: "absolute",
      left: (layerBox.width - width) / 2,
      top: (layerBox.height - height) / 2,
      width,
      height,
      maxWidth: "none",
      objectFit: "cover",
      objectPosition: "center",
      display: "block",
    };
  };

  const total = totalRef.current;
  const recorded = takes.reduce((sum, take) => sum + take.seconds, 0) || total;
  // Chrome's MediaRecorder blobs have no duration metadata, so fall back to what we timed.
  const finiteLength = Number.isFinite(clipLength) && clipLength > 0 ? clipLength : recorded;
  const spent = Math.min(limit, total + elapsed);
  const progress = limit > 0 ? Math.min(1, spent / limit) : 0;
  const limitReached = total >= limit - 0.05 && !recording;

  /** Keeps the clip and its take, so a reload does not lose the recording. */
  const rememberTake = (take: VoiceoverTake | null) => {
    if (!review) return;
    const length = Number.isFinite(clipLength) && clipLength > 0 ? clipLength : finiteLength;
    void saveReviewDraft({ file: review.file, poster, durationSeconds: length, voiceover: take });
  };

  const stopVoiceTake = () => {
    const recorder = voiceRecorder.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    voiceRecorder.current = null;
    voiceMic.current?.getTracks().forEach((track) => track.stop());
    voiceMic.current = null;
    if (voiceTimer.current !== null) {
      window.clearInterval(voiceTimer.current);
      voiceTimer.current = null;
    }
    const video = reviewVideoRef.current;
    if (video) {
      video.muted = true;
      video.pause();
    }
    setVoiceRecording(false);
    setVoiceTime(0);
  };

  /** Records the microphone while the clip plays, so the words land on the picture. */
  const startVoiceTake = async () => {
    const video = reviewVideoRef.current;
    if (!video) return;
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError("No microphone in this browser.");
      return;
    }
    if (voiceover) {
      URL.revokeObjectURL(voiceover.url);
      setVoiceover(null);
    }
    let mic: MediaStream;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setVoiceError("Mic blocked. Allow it for this site.");
      return;
    }
    voiceMic.current = mic;
    const recorder = new MediaRecorder(mic);
    voiceChunks.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) voiceChunks.current.push(event.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(voiceChunks.current, { type: recorder.mimeType || "audio/webm" });
      voiceChunks.current = [];
      if (blob.size === 0) return;
      const duration = Math.max(0.2, (performance.now() - voiceStarted.current) / 1000);
      const take = { url: URL.createObjectURL(blob), blob, duration };
      setVoiceover(take);
      rememberTake(take);
    };
    voiceRecorder.current = recorder;
    voiceStarted.current = performance.now();
    recorder.start(200);
    setVoiceRecording(true);
    setVoiceTime(0);
    if (prefs.haptics && navigator.vibrate) navigator.vibrate(14);
    video.currentTime = 0;
    video.muted = !voiceOriginal;
    void video.play().catch(() => {});
    // A clip that has not reported its length yet still needs an end point.
    const end = finiteLength > 0.2 ? finiteLength : 60;
    voiceTimer.current = window.setInterval(() => {
      const at = video.currentTime;
      const held = (performance.now() - voiceStarted.current) / 1000;
      setVoiceTime(at > 0 ? at : held);
      if (at >= end - 0.06 || held >= 60) stopVoiceTake();
    }, 80);
  };

  const toggleVoiceTake = () => {
    if (voiceRecording) stopVoiceTake();
    else void startVoiceTake();
  };

  const closeVoiceSheet = () => {
    if (voiceRecording) stopVoiceTake();
    setVoiceOpen(false);
    // Start the clip again, so the take can be heard with the picture.
    const video = reviewVideoRef.current;
    if (video) {
      video.currentTime = 0;
      video.muted = false;
      void video.play().catch(() => {
        /* the user can tap play on the clip */
      });
    }
  };

  const clearVoiceover = () => {
    if (voiceRecording) stopVoiceTake();
    if (voiceover) URL.revokeObjectURL(voiceover.url);
    setVoiceover(null);
    rememberTake(null);
  };

  const setOriginalSound = (on: boolean) => {
    setVoiceOriginal(on);
    const video = reviewVideoRef.current;
    if (video && voiceRecording) video.muted = !on;
  };

  // Progress rings the shutter; every clip end leaves a bold white tick on it.
  const ringLength = 2 * Math.PI * RING.radius;
  const ringOffset = ringLength * (1 - progress);
  const clipTicks = (() => {
    let cumulative = 0;
    return takes.map((take) => {
      cumulative += take.seconds;
      const fraction = limit > 0 ? Math.min(1, cumulative / limit) : 0;
      const angle = fraction * Math.PI * 2 - Math.PI / 2;
      const inner = RING.radius - RING.stroke - 1;
      const outer = RING.radius + RING.stroke + 1;
      return {
        id: take.id,
        x1: RING.size / 2 + Math.cos(angle) * inner,
        y1: RING.size / 2 + Math.sin(angle) * inner,
        x2: RING.size / 2 + Math.cos(angle) * outer,
        y2: RING.size / 2 + Math.sin(angle) * outer,
      };
    });
  })();

  return (
    <div className="recorder" ref={layerRef} style={LAYER} role="dialog" aria-label="Camera">
      {!review ? (
        <>
          <video
            ref={videoRef}
            className={`recorder-video${facing === "user" ? " mirrored" : ""}`}
            style={coverStyle(cameraAspect)}
            autoPlay
            muted
            playsInline
            onLoadedMetadata={(event) => {
              const { videoWidth, videoHeight } = event.currentTarget;
              if (videoWidth && videoHeight) setCameraAspect(videoWidth / videoHeight);
            }}
          />

          {/* The OS camera picker still works where getUserMedia is blocked. */}
          <input
            ref={captureRef}
            type="file"
            accept="video/*"
            capture="environment"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              if (!file) return;
              stopStream();
              setReview({ file, preview: URL.createObjectURL(file) });
              setPoster(undefined);
              setMode("review");
              setBlocked(null);
              setError(null);
            }}
          />

          <div className="recorder-top" style={TOP_BAR}>
            <button className="recorder-close" onClick={onClose} aria-label="Close camera">
              <Icon name="close" size={22} />
            </button>
            <div className="rec-top-right">
              {recording && (
                <span className="rec-label">
                  <i /> REC {clock(elapsed)}
                </span>
              )}
              {!recording && takes.length > 0 && (
                <button className="rec-next" onClick={finishAll}>
                  Next
                </button>
              )}
            </div>
          </div>

          <div className="recorder-rail">
            <button className="rail-btn" onClick={flip} aria-label="Flip camera" disabled={recording || takes.length > 0}>
              <Icon name="repost" size={22} />
            </button>
            <button
              className={`rail-btn${flashOn ? " on" : ""}`}
              onClick={toggleFlash}
              aria-label="Flash"
              aria-pressed={flashOn}
            >
              <Icon name="lightning" size={22} />
            </button>
            <span className="rail-sep" />
            <button
              className="rail-btn"
              onClick={() => setTimer(timer === 0 ? 3 : timer === 3 ? 10 : 0)}
              aria-label="Timer"
            >
              <Icon name="clock" size={22} />
              <span className="rail-tag">{timer ? `${timer}s` : "Off"}</span>
            </button>
            <button
              className="rail-btn"
              onClick={() => {
                const current = SPEEDS.indexOf(speed as (typeof SPEEDS)[number]);
                setSpeed(SPEEDS[(current + 1) % SPEEDS.length]);
              }}
              aria-label="Speed"
            >
              <span className="rail-speed">{speed}x</span>
            </button>
          </div>

          {countdown !== null && <span className="rec-countdown">{countdown || "Go"}</span>}

          {error && (
            <div className="recorder-error">
              <span>{error}</span>
              <div className="rec-error-actions">
                <button onClick={onPickLibrary}>Choose from library</button>
                {blocked && touchOnly && (
                  <button onClick={() => captureRef.current?.click()}>Film with phone camera</button>
                )}
                {(blocked === "frame" || blocked === "other") && (
                  <button onClick={() => window.open(window.location.href, "_blank", "noopener,noreferrer")}>
                    Open in new tab
                  </button>
                )}
                {blocked === "denied" && <button onClick={() => window.location.reload()}>Reload</button>}
                {blocked && <button onClick={() => void startStream()}>Try again</button>}
              </div>
            </div>
          )}

          <div className="recorder-bottom" style={BOTTOM_BAR}>
            <div className="duration-row">
              {DURATIONS.map((seconds) => (
                <button
                  key={seconds}
                  className={`duration-chip${limit === seconds ? " active" : ""}`}
                  onClick={() => setLimit(seconds)}
                  disabled={recording}
                >
                  {durationLabel(seconds)}
                </button>
              ))}
            </div>

            <div className="record-row">
              <button className="gallery-btn" onClick={onPickLibrary} aria-label="Pick from library">
                <Icon name="video" size={19} />
              </button>
              <div className="record-center">
                <span className="record-clock">{clock(spent)}</span>
                <div className="record-wrap">
                  <svg
                    className="record-ring"
                    viewBox={`0 0 ${RING.size} ${RING.size}`}
                    aria-hidden="true"
                  >
                    <circle
                      cx={RING.size / 2}
                      cy={RING.size / 2}
                      r={RING.radius}
                      fill="none"
                      stroke="rgba(255,255,255,0.32)"
                      strokeWidth={RING.stroke}
                    />
                    <circle
                      cx={RING.size / 2}
                      cy={RING.size / 2}
                      r={RING.radius}
                      fill="none"
                      stroke="#ff5a1f"
                      strokeWidth={RING.stroke}
                      strokeLinecap="round"
                      strokeDasharray={ringLength}
                      strokeDashoffset={ringOffset}
                      transform={`rotate(-90 ${RING.size / 2} ${RING.size / 2})`}
                    />
                    {clipTicks.map((tick) => (
                      <line
                        key={tick.id}
                        x1={tick.x1}
                        y1={tick.y1}
                        x2={tick.x2}
                        y2={tick.y2}
                        stroke="#fff"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    ))}
                  </svg>
                  <button
                    className={`record-btn${recording ? " recording" : ""}`}
                    onPointerDown={onRecordDown}
                    onPointerUp={onRecordUp}
                    onPointerCancel={onRecordUp}
                    onContextMenu={(event) => event.preventDefault()}
                    onClick={(event) => {
                      // Keyboard activation only; pointer presses are handled above.
                      if (event.detail === 0) onRecord();
                    }}
                    aria-label={recording ? "Stop recording" : "Record"}
                    disabled={!recording && limitReached}
                  >
                    <span />
                  </button>
                </div>
              </div>
              <span className="record-total">
                {takes.length > 0 ? `${takes.length} clip${takes.length === 1 ? "" : "s"}` : ""}
              </span>
            </div>
            <p className="recorder-hint">
              {recording
                ? `Recording take ${takes.length + 1} · ${clock(elapsed)}`
                : limitReached
                  ? `All ${durationLabel(limit)} used. Tap Next, or start over.`
                  : takes.length > 0
                    ? "Record another, or tap Next."
                    : timer
                      ? `Starts in ${timer}s`
                      : "Tap to record. Hold to stop on release."}
            </p>
            {takes.length > 0 && !recording && (
              <button className="rec-startover" onClick={startOver}>
                Start over
              </button>
            )}
          </div>
        </>
      ) : mode === "review" ? (
        <>
          <div className="recorder-stage">
            <video
              ref={reviewVideoRef}
              className="recorder-video"
              style={coverStyle(reviewAspect)}
              src={review.preview}
              playsInline
              muted={!voiceOriginal}
              loop={!voiceRecording}
              autoPlay
              onLoadedMetadata={(event) => {
                const video = event.currentTarget;
                if (video.videoWidth && video.videoHeight) setReviewAspect(video.videoWidth / video.videoHeight);
                if (Number.isFinite(video.duration) && video.duration > 0) {
                  setClipLength(video.duration);
                } else {
                  video.currentTime = 1e7;
                }
              }}
              onDurationChange={(event) => {
                const length = event.currentTarget.duration;
                if (Number.isFinite(length) && length > 0) setClipLength(length);
              }}
            />
            {voiceover && !voiceOpen && (
              <audio ref={voicePlayRef} src={voiceover.url} preload="auto" />
            )}
          </div>

          <div className="clip-top">
            <button className="clip-discard" onClick={retake} aria-label="Discard clip">
              <Icon name="close" size={20} />
            </button>
            <div className="clip-top-right">
              <button className="clip-edit-btn" onClick={() => setMode("editor")} aria-label="Open clip editor">
                <Icon name="clapper" size={18} />
                <span>Edit</span>
              </button>
              <button
                className={`clip-voice-btn${voiceover ? " on" : ""}`}
                onClick={() => setVoiceOpen(true)}
                aria-label="Record voiceover"
                title="Voiceover"
              >
                <Icon name="mic" size={18} />
              </button>
            </div>
          </div>

          {poster && <img className="cover-thumb" src={poster} alt="Chosen cover" />}

          <div className="review-bar">
            <div className="review-meta">
              <strong>Review clip</strong>
              <span>
                {takes.length > 1 ? `${takes.length} clips · ` : ""}
                {clock(finiteLength)}
              </span>
            </div>
            {error && <p className="loc-error">{error}</p>}
            <div className="editor-actions">
              <button className="btn btn-ghost" onClick={retake}>
                Retake
              </button>
              <button
                className="btn btn-primary"
                onClick={() => void finishClip()}
                disabled={mixing}
              >
                {mixing ? `Adding voiceover ${Math.round(mixProgress * 100)}%` : "Use this clip"}
              </button>
            </div>
            <p className="recorder-hint">
              {voiceover
                ? `Voiceover · ${clock(voiceover.duration)}. Tap the mic to replace.`
                : "Looping."}
            </p>
          </div>
          <VoiceoverSheet
            open={voiceOpen}
            duration={finiteLength}
            time={voiceTime}
            recording={voiceRecording}
            take={voiceover}
            original={voiceOriginal}
            error={voiceError}
            onRecord={toggleVoiceTake}
            onOriginal={setOriginalSound}
            onDone={closeVoiceSheet}
            onClose={closeVoiceSheet}
            onClear={clearVoiceover}
          />
        </>
      ) : (
        <ClipEditor
          file={review.file}
          preview={review.preview}
          poster={poster}
          aspect={reviewAspect ?? 9 / 16}
          voiceover={voiceover ? { url: voiceover.url, duration: voiceover.duration } : null}
          onCover={setPoster}
          onUse={onUse}
          onBack={() => setMode("review")}
          onRetake={retake}
        />
      )}

    </div>
  );
}

/**
 * Records a voiceover over the reviewed clip: a timeline strip to follow and
 * one big record button, with the clip's own sound on or off.
 */
function VoiceoverSheet({
  open,
  duration,
  time,
  recording,
  take,
  original,
  error,
  onRecord,
  onOriginal,
  onDone,
  onClose,
  onClear,
}: {
  open: boolean;
  duration: number;
  time: number;
  recording: boolean;
  take: VoiceoverTake | null;
  original: boolean;
  error: string | null;
  onRecord: () => void;
  onOriginal: (on: boolean) => void;
  onDone: () => void;
  onClose: () => void;
  onClear: () => void;
}) {
  if (!open) return null;
  const filled = duration > 0 ? Math.min(1, time / duration) : 0;
  const hint = recording
    ? "Recording. Tap to stop."
    : take
      ? `Voiceover saved · ${clock(take.duration)}. Record again to replace it.`
      : "Talk over the clip.";
  return (
    <div className="voice-sheet" role="dialog" aria-label="Voiceover">
      <div className="voice-head">
        <strong>Voiceover</strong>
        {take && !recording && (
          <button className="voice-clear" onClick={onClear}>
            Clear
          </button>
        )}
        <button className="voice-close" onClick={onClose} aria-label="Close voiceover">
          <Icon name="close" size={18} />
        </button>
      </div>

      <div className="voice-track" aria-hidden="true">
        <span className="voice-fill" style={{ width: `${filled * 100}%` }} />
        <span className="voice-head-line" style={{ left: `${filled * 100}%` }} />
      </div>
      <span className="voice-time">
        {clock(recording || time > 0 ? time : (take?.duration ?? 0))} / {clock(duration)}
      </span>

      <button
        className={`voice-record${recording ? " on" : ""}`}
        onClick={onRecord}
        aria-label={recording ? "Stop recording" : "Record voiceover"}
        aria-pressed={recording}
      >
        <Icon name="mic" size={26} />
      </button>
      <p className="voice-hint">{hint}</p>
      {error && <p className="voice-error">{error}</p>}

      <div className="voice-foot">
        <label className="voice-original">
          <input
            type="checkbox"
            checked={original}
            onChange={(event) => onOriginal(event.currentTarget.checked)}
          />
          Original sound
        </label>
        <button className="voice-done" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}
