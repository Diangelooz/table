import { activeWord, HIGHLIGHT_WORD_COLOR } from "../editor/textStyles";

/**
 * Bakes the editor timeline into a new clip file. Trims, speeds and multiple
 * clips are real here: each range is played in order at its chosen rate and
 * re-recorded through one canvas and one audio graph, so the uploaded file is
 * the edited sequence. Runs in real time.
 */

export interface ClipEdit {
  /** Seconds into the source clip where playback starts. */
  start: number;
  /** Seconds into the source clip where playback stops. */
  end: number;
  speed: number;
}

/** An effect across the cut between two segments, in timeline seconds. */
export interface SequenceTransition {
  type: "fade" | "flash";
  /** Total length, half on each side of the cut. */
  duration: number;
}

export interface SequenceSegment extends ClipEdit {
  url: string;
  /** 0 to 1, applied to the clip's own sound. */
  volume?: number;
  /** CSS filter string baked into this segment's frames. */
  filter?: string;
  /** Effect arriving from the previous segment's cut. */
  transitionIn?: SequenceTransition;
  /** Effect leaving through the cut into the next segment. */
  transitionOut?: SequenceTransition;
}

/** A music bed or a voice mixed under the recorded sequence. */
export interface SequenceAudio {
  url: string;
  /** Timeline window, in seconds. */
  start: number;
  end: number;
  volume: number;
  /** This is the voice, so the music can step back under it. */
  isVoice?: boolean;
  /** Step back while the voice plays. */
  duck?: boolean;
  /** Music level while the voice plays, 0 to 1. Default 0.25. */
  duckTo?: number;
}

/** Ways to stop a long render from the screen. */
export interface SequenceOptions {
  cancelled?: () => boolean;
}

/** A caption drawn over the recorded frames. */
export interface SequenceOverlay {
  text: string;
  /** Timeline window, in seconds. */
  start: number;
  end: number;
  /** Font weight, 300 to 900. */
  weight?: number;
  /** Colour the spoken word. */
  highlight?: boolean;
  /** Centre on the frame, 0 to 1 of width and height. */
  x: number;
  y: number;
  /** Text height as a fraction of the frame height. */
  size: number;
  color: string;
  plate: boolean;
}

export interface EditedClip {
  file: File;
  preview: string;
  durationSeconds: number;
}

function supportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4;codecs=h264",
    "video/mp4",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

/** Canvas re-recording needs both MediaRecorder and canvas.captureStream. */
export function canEditClips(): boolean {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype
  );
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (!word) continue;
      const next = line ? `${line} ${word}` : word;
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

function drawOverlays(
  context: CanvasRenderingContext2D,
  overlays: SequenceOverlay[],
  seconds: number,
  width: number,
  height: number,
) {
  overlays.forEach((overlay) => {
    if (seconds < overlay.start || seconds >= overlay.end) return;
    const size = Math.max(14, Math.round(overlay.size * height));
    context.font = `${overlay.weight ?? 700} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const lines = wrapText(context, overlay.text, width * 0.82).filter(
      (line, index) => line.length > 0 || index === 0,
    );
    if (lines.length === 0) return;
    const lineHeight = size * 1.18;
    const cx = overlay.x * width;
    const top = overlay.y * height - (lines.length * lineHeight) / 2;
    if (overlay.plate) {
      const widest = lines.reduce((max, line) => Math.max(max, context.measureText(line).width), 0);
      const padX = size * 0.3;
      const padY = size * 0.16;
      context.fillStyle = "rgba(10, 10, 12, 0.42)";
      context.beginPath();
      if (typeof context.roundRect === "function") {
        context.roundRect(cx - widest / 2 - padX, top - padY, widest + padX * 2, lines.length * lineHeight + padY * 2, size * 0.22);
      } else {
        context.rect(cx - widest / 2 - padX, top - padY, widest + padX * 2, lines.length * lineHeight + padY * 2);
      }
      context.fill();
    }
    // A soft shadow keeps words without a plate readable over bright food.
    context.shadowColor = "rgba(0, 0, 0, 0.55)";
    context.shadowBlur = size * 0.22;
    if (overlay.highlight) {
      const share = (seconds - overlay.start) / Math.max(0.001, overlay.end - overlay.start);
      const active = activeWord(overlay.text, share);
      // Words are placed one by one so the spoken one can change colour.
      let wordIndex = 0;
      context.textAlign = "left";
      lines.forEach((line, index) => {
        const parts = line.split(/\s+/).filter(Boolean);
        const y = top + lineHeight * (index + 0.5);
        const lineWidth = context.measureText(parts.join(" ")).width;
        const space = context.measureText(" ").width;
        let x = cx - lineWidth / 2;
        parts.forEach((part) => {
          context.fillStyle = wordIndex === active ? HIGHLIGHT_WORD_COLOR : overlay.color;
          context.fillText(part, x, y);
          x += context.measureText(part).width + space;
          wordIndex += 1;
        });
      });
      context.textAlign = "center";
    } else {
      context.fillStyle = overlay.color;
      lines.forEach((line, index) => context.fillText(line, cx, top + lineHeight * (index + 0.5)));
    }
    context.shadowColor = "transparent";
    context.shadowBlur = 0;
  });
}

/** How much black or white the cut adds at this point of a segment. */
function cutStrength(local: number, length: number, segment: SequenceSegment) {
  let fade = 0;
  let flash = 0;
  const mark = (transition: SequenceTransition | undefined, distance: number) => {
    if (!transition) return;
    const half = transition.duration / 2;
    if (half <= 0 || distance >= half) return;
    const strength = Math.min(1, Math.max(0, 1 - distance / half));
    if (transition.type === "fade") fade = Math.max(fade, strength);
    else flash = Math.max(flash, strength);
  };
  mark(segment.transitionIn, local);
  mark(segment.transitionOut, length - local);
  return { fade, flash };
}

function seek(video: HTMLVideoElement, seconds: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - seconds) < 0.01) {
      resolve();
      return;
    }
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = seconds;
  });
}

function loadSource(video: HTMLVideoElement, url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error("That clip could not be opened."));
    };
    const cleanup = () => {
      video.removeEventListener("loadedmetadata", done);
      video.removeEventListener("error", fail);
    };
    video.addEventListener("loadedmetadata", done);
    video.addEventListener("error", fail);
    video.src = url;
  });
}

/**
 * Records several source ranges into one file, back to back. Each segment can
 * come from a different file; audio is carried through the same Web Audio
 * graph so the result keeps every clip's sound.
 */
export async function renderSequence(
  segments: SequenceSegment[],
  onProgress?: (fraction: number) => void,
  overlays: SequenceOverlay[] = [],
  tracks: SequenceAudio[] = [],
  options: SequenceOptions = {},
): Promise<EditedClip> {
  if (!canEditClips()) throw new Error("This browser can't apply edits to a clip.");
  const usable = segments.filter((segment) => segment.end > segment.start + 0.02);
  if (usable.length === 0) throw new Error("There is nothing to use on the timeline.");

  const AudioContextClass =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) throw new Error("This browser can't mix audio.");
  const audioContext = new AudioContextClass();
  void audioContext.resume();

  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";

  let stream: MediaStream | null = null;
  let stallTimer = 0;
  let duckTimer = 0;
  const audioEls: HTMLAudioElement[] = [];
  const audioTimers: number[] = [];

  try {
    const width = 1080;
    const height = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser can't render video.");

    stream = canvas.captureStream(30);

    // One element source: the video's src changes per segment, and all of the
    // sound still reaches the recorder through this graph.
    const elementSource = audioContext.createMediaElementSource(video);
    const destination = audioContext.createMediaStreamDestination();
    const clipGain = audioContext.createGain();
    clipGain.gain.value = 1;
    elementSource.connect(clipGain);
    clipGain.connect(destination);

    // Each extra track has its own element and level, so music and voice play
    // together. The music steps back while the voice talks.
    const mixes: { el: HTMLAudioElement; gain: GainNode; base: number; track: SequenceAudio }[] = [];
    for (const track of tracks.filter((item) => item.end > item.start)) {
      const el = document.createElement("audio");
      el.src = track.url;
      el.preload = "auto";
      audioEls.push(el);
      const source = audioContext.createMediaElementSource(el);
      const gain = audioContext.createGain();
      const base = Math.min(Math.max(track.volume, 0), 1);
      gain.gain.value = base;
      source.connect(gain);
      gain.connect(destination);
      mixes.push({ el, gain, base, track });
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          el.removeEventListener("loadedmetadata", done);
          window.clearTimeout(wait);
          resolve();
        };
        const wait = window.setTimeout(done, 2500);
        el.addEventListener("loadedmetadata", done);
      });
    }

    destination.stream.getAudioTracks().forEach((t) => stream?.addTrack(t));
    await audioContext.resume();

    const mime = supportedMimeType();
    const recorder = new MediaRecorder(stream, {
      ...(mime ? { mimeType: mime } : {}),
      videoBitsPerSecond: 4_000_000,
      audioBitsPerSecond: 128_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mime || "video/webm" }));
      recorder.onerror = () => reject(new Error("The edit stopped before it finished."));
    });

    const totalSeconds = usable.reduce(
      (sum, segment) => sum + (segment.end - segment.start) / Math.max(segment.speed, 0.01),
      0,
    );

    video.muted = true;
    recorder.start(250);
    let completed = 0;

    for (const mix of mixes) {
      const element = mix.el;
      audioTimers.push(
        window.setTimeout(
          () => {
            element.currentTime = 0;
            void element.play().catch(() => {
              /* silent background sound is better than a failed edit */
            });
          },
          Math.max(0, mix.track.start * 1000),
        ),
      );
      audioTimers.push(window.setTimeout(() => element.pause(), Math.max(0, mix.track.end * 1000)));
    }

    // Ducking follows the timeline position the frames are drawn at.
    const voice = mixes.find((mix) => mix.track.isVoice)?.track ?? null;
    let played = 0;
    if (voice) {
      duckTimer = window.setInterval(() => {
        const talking = played >= voice.start && played < voice.end;
        for (const mix of mixes) {
          if (!mix.track.duck) continue;
          const level = mix.base * (talking ? mix.track.duckTo ?? 0.25 : 1);
          mix.gain.gain.setTargetAtTime(level, audioContext.currentTime, 0.08);
        }
      }, 120);
    }

    for (const segment of usable) {
      const speed = segment.speed > 0 ? segment.speed : 1;
      const segmentSeconds = (segment.end - segment.start) / speed;

      await loadSource(video, segment.url);
      const sourceDuration =
        Number.isFinite(video.duration) && video.duration > 0 ? video.duration : segment.end;
      const start = Math.max(0, Math.min(segment.start, Math.max(0, sourceDuration - 0.2)));
      const end = Math.max(start + 0.2, Math.min(segment.end, sourceDuration));

      await seek(video, start);
      video.playbackRate = speed;
      clipGain.gain.value = Math.min(Math.max(segment.volume ?? 1, 0), 1);
      await video.play();

      await new Promise<void>((resolve, reject) => {
        stallTimer = window.setTimeout(
          () => reject(new Error("The edit took too long. Try a shorter clip or 1x speed.")),
          segmentSeconds * 1000 * 2 + 5000,
        );
        let frame = 0;
        const stop = () => {
          window.cancelAnimationFrame(frame);
          window.clearTimeout(stallTimer);
          video.onended = null;
          video.pause();
          resolve();
        };
        const draw = () => {
          if (video.readyState >= 2 && video.videoWidth) {
            const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
            const drawWidth = video.videoWidth * scale;
            const drawHeight = video.videoHeight * scale;
            // The grade touches the video pixels only, so captions stay clean.
            context.filter = segment.filter || "none";
            context.drawImage(video, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
            context.filter = "none";
            const local = (video.currentTime - start) / speed;
            played = completed + local;
            if (overlays.length > 0) {
              drawOverlays(context, overlays, completed + local, width, height);
            }
            // Transitions cover the whole frame, captions included, the same
            // way the stage plays them.
            const cut = cutStrength(local, segmentSeconds, segment);
            if (cut.fade > 0.001) {
              context.fillStyle = `rgba(0, 0, 0, ${cut.fade.toFixed(3)})`;
              context.fillRect(0, 0, width, height);
            }
            if (cut.flash > 0.001) {
              context.fillStyle = `rgba(255, 255, 255, ${cut.flash.toFixed(3)})`;
              context.fillRect(0, 0, width, height);
            }
          }
          const progress = Math.min(1, Math.max(0, (video.currentTime - start) / (end - start)));
          onProgress?.(Math.min(1, (completed + progress * segmentSeconds) / totalSeconds));

          if (video.ended || video.currentTime >= end - 0.01 || options.cancelled?.()) {
            stop();
            return;
          }
          frame = window.requestAnimationFrame(draw);
        };
        video.onended = stop;
        draw();
      });

      if (options.cancelled?.()) throw new Error("cancelled");

      completed += segmentSeconds;
    }

    window.clearTimeout(stallTimer);
    if (recorder.state !== "inactive") recorder.stop();
    const blob = await finished;
    if (!blob.size) throw new Error("The edit came out empty. Try again.");
    const type = blob.type || mime || "video/webm";
    const extension = type.includes("mp4") ? "mp4" : "webm";
    const file = new File([blob], `table-edit-${Date.now()}.${extension}`, { type });
    onProgress?.(1);
    return {
      file,
      preview: URL.createObjectURL(blob),
      durationSeconds: Math.max(0.2, totalSeconds),
    };
  } finally {
    window.clearTimeout(stallTimer);
    window.clearInterval(duckTimer);
    for (const timer of audioTimers) window.clearTimeout(timer);
    for (const el of audioEls) {
      el.pause();
      el.removeAttribute("src");
    }
    stream?.getTracks().forEach((track) => track.stop());
    void audioContext.close();
  }
}

/** Single-clip convenience wrapper. */
export async function renderClip(
  source: File,
  edit: ClipEdit,
  onProgress?: (fraction: number) => void,
): Promise<EditedClip> {
  const url = URL.createObjectURL(source);
  try {
    return await renderSequence([{ ...edit, url }], onProgress);
  } finally {
    URL.revokeObjectURL(url);
  }
}
