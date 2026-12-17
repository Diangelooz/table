import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Icon } from "../ui";
import { boundaryTransition, clamp, projectDuration, sourceTime, timecode } from "./project";
import type { EditorSession } from "./store";
import type { EditorAsset, EditorClip, EditorText } from "./types";

/** Frames from the asset strip that actually fall inside the clip's trim. */
function clipFrames(all: string[], asset: EditorAsset | undefined, clip: EditorClip) {
  if (all.length === 0 || !asset || asset.duration <= 0) return [];
  const inside = all.filter((_, index) => {
    const at = ((index + 0.5) / all.length) * asset.duration;
    return at >= clip.sourceIn - 0.02 && at <= clip.sourceOut + 0.02;
  });
  if (inside.length > 0) return inside;
  const mid = (clip.sourceIn + clip.sourceOut) / 2;
  const index = clamp(Math.floor((mid / asset.duration) * all.length), 0, all.length - 1);
  return [all[index]];
}

/** Main-track timeline: ruler, clips, drag to reorder, snapping, trim edges. */
export function Timeline({
  session,
  assets,
  filmstrips,
  poster,
  onSeek,
}: {
  session: EditorSession;
  assets: EditorAsset[];
  filmstrips: Record<string, string[]>;
  poster?: string;
  onSeek: (seconds: number) => void;
}) {
  const laneRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const trimRef = useRef<"start" | "end" | null>(null);
  /** A caption edge being stretched, with the seconds-per-pixel it started with. */
  const textGrip = useRef<{ id: string; edge: "start" | "end"; x: number; text: EditorText; width: number } | null>(
    null,
  );
  const dragRef = useRef<{ id: string; startX: number; moved: boolean; target: number } | null>(null);
  /** The voice chip being moved, or its end being trimmed. */
  const voiceGrip = useRef<{ mode: "move" | "end"; x: number; start: number; duration: number } | null>(null);
  const voiceMoved = useRef(false);
  const scrubRef = useRef<number | null>(null);
  const scrubFrame = useRef<number | null>(null);
  const scrubX = useRef(0);
  const scrubBefore = useRef(0);
  /** Fingers on the timeline, so two of them can pinch the zoom. */
  const pins = useRef(new Map<number, number>());
  const pinch = useRef<{ dist: number; zoom: number; time: number; mid: number } | null>(null);
  /** Keeps the playhead auto-scroll from fighting a pinch. */
  const pinchHold = useRef(false);

  const [dragging, setDragging] = useState<{ clipId: string; dx: number } | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);

  const project = session.project;
  const selected = session.clip;
  const span = Math.max(project ? projectDuration(project) : 0, 0.2);
  const zoom = session.zoom;

  const ticks = useMemo(() => {
    const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
    const step = steps.find((value) => value * zoom >= 64) ?? 600;
    const labels: number[] = [];
    for (let time = 0; time <= span + 0.001; time += step) labels.push(time);
    return labels;
  }, [span, zoom]);

  // Clip edges, the start and the playhead are the things a drag can grab.
  const snapPoints = useMemo(() => {
    const points = new Set<number>([0, session.playhead]);
    project?.clips.forEach((clip) => {
      points.add(clip.start);
      points.add(clip.start + clip.duration);
    });
    return [...points];
  }, [project, session.playhead]);

  const playPct = clamp((session.playhead / span) * 100, 0, 100);
  const laneWidth = Math.max(Math.round(span * zoom), 320);

  // Keep the playhead in view while it moves, including after an import.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || pinchHold.current) return;
    const x = 12 + (session.playhead / span) * laneWidth;
    const view = scroller.clientWidth;
    if (x < scroller.scrollLeft + 24 || x > scroller.scrollLeft + view - 24) {
      scroller.scrollLeft = Math.max(0, x - view * 0.4);
    }
  }, [session.playhead, span, laneWidth]);

  useEffect(
    () => () => {
      if (scrubFrame.current !== null) window.cancelAnimationFrame(scrubFrame.current);
    },
    [],
  );

  if (!project || !selected) return null;

  const assetOf = (clip: EditorClip) => assets.find((asset) => asset.id === clip.assetId);

  const timeAt = (clientX: number) => {
    const rect = laneRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    const raw = clamp(((clientX - rect.left) / rect.width) * span, 0, span);
    if (!session.snap) return raw;
    const threshold = Math.min(0.3, 10 / zoom);
    let best = raw;
    let distance = threshold;
    for (const point of snapPoints) {
      const gap = Math.abs(point - raw);
      if (gap < distance) {
        distance = gap;
        best = point;
      }
    }
    return best;
  };

  const seekTo = (clientX: number) => {
    const time = timeAt(clientX);
    session.setPlayhead(time);
    onSeek(time);
  };

  const flushScrub = () => {
    scrubFrame.current = null;
    seekTo(scrubX.current);
  };

  const beginScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // A second finger means a pinch, not a scrub.
    if (pins.current.size > 1) return;
    event.preventDefault();
    scrubBefore.current = session.playhead;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    scrubRef.current = event.pointerId;
    scrubX.current = event.clientX;
    seekTo(event.clientX);
  };

  const moveScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (scrubRef.current !== event.pointerId) return;
    scrubX.current = event.clientX;
    // One seek per frame keeps a finger drag smooth instead of flooding the video.
    if (scrubFrame.current === null) {
      scrubFrame.current = window.requestAnimationFrame(flushScrub);
    }
  };

  const endScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (scrubRef.current !== event.pointerId) return;
    scrubRef.current = null;
    if (scrubFrame.current !== null) {
      window.cancelAnimationFrame(scrubFrame.current);
      scrubFrame.current = null;
    }
    seekTo(event.clientX);
  };

  const cancelScrub = () => {
    scrubRef.current = null;
    if (scrubFrame.current !== null) {
      window.cancelAnimationFrame(scrubFrame.current);
      scrubFrame.current = null;
    }
  };

  const pinchCentre = () => {
    const scroller = scrollRef.current;
    const rect = laneRef.current?.getBoundingClientRect();
    if (!scroller || !rect || rect.width === 0) return null;
    const xs = [...pins.current.values()];
    if (xs.length < 2) return null;
    const mid = (xs[0] + xs[1]) / 2;
    return {
      dist: Math.abs(xs[0] - xs[1]) || 1,
      zoom: session.zoom,
      time: clamp(((mid - rect.left) / rect.width) * span, 0, span),
      mid: mid - scroller.getBoundingClientRect().left,
    };
  };

  const beginPinch = () => {
    const centre = pinchCentre();
    if (!centre) return;
    pinch.current = centre;
    pinchHold.current = true;
    scrubRef.current = null;
    if (scrubFrame.current !== null) {
      window.cancelAnimationFrame(scrubFrame.current);
      scrubFrame.current = null;
    }
    // The first finger may have moved the playhead: put it back.
    session.setPlayhead(scrubBefore.current);
    onSeek(scrubBefore.current);
  };

  const movePinch = () => {
    const start = pinch.current;
    const xs = [...pins.current.values()];
    if (!start || xs.length < 2) return;
    const dist = Math.abs(xs[0] - xs[1]) || 1;
    const next = clamp((start.zoom * dist) / start.dist, 24, 360);
    session.setZoom(next);
    const scroller = scrollRef.current;
    if (!scroller) return;
    // Keep the moment under the fingers in the same place on screen.
    const width = Math.max(span * next, 320);
    scroller.scrollLeft = Math.max(0, 12 + (start.time / span) * width - start.mid);
  };

  const releasePin = (event: ReactPointerEvent<HTMLDivElement>) => {
    pins.current.delete(event.pointerId);
    if (pins.current.size < 2) {
      pinch.current = null;
      pinchHold.current = false;
    }
  };

  const patchTrim = (kind: "start" | "end", timelineSeconds: number) => {
    const clip = selected;
    const asset = assetOf(clip);
    const limit = asset?.duration ?? selected.sourceOut;
    if (kind === "start") {
      const next = clamp(sourceTime(clip, timelineSeconds), 0, clip.sourceOut - 0.2);
      session.patchClip(clip.id, { sourceIn: next });
      return;
    }
    const next = clamp(sourceTime(clip, timelineSeconds), clip.sourceIn + 0.2, limit);
    session.patchClip(clip.id, { sourceOut: next });
  };

  /** Drags the voice chip to a new start, or its handle to a new length. */
  const beginVoice = (event: ReactPointerEvent<HTMLElement>, mode: "move" | "end") => {
    const voice = project.voice;
    if (!voice) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    session.beginEdit();
    voiceGrip.current = { mode, x: event.clientX, start: voice.start, duration: voice.duration };
    voiceMoved.current = false;
  };

  const moveVoice = (event: ReactPointerEvent<HTMLElement>) => {
    const grip = voiceGrip.current;
    const voice = project.voice;
    if (!grip || !voice) return;
    const dx = event.clientX - grip.x;
    if (Math.abs(dx) > 3) voiceMoved.current = true;
    const delta = dx / Math.max(zoom, 1);
    if (grip.mode === "move") {
      let start = clamp(grip.start + delta, 0, Math.max(0, span - grip.duration));
      if (session.snap) {
        const threshold = Math.min(0.3, 10 / zoom);
        const near = snapPoints.find((point) => Math.abs(point - start) < threshold);
        if (near !== undefined) start = near;
      }
      session.patchVoice({ start: Math.round(start * 100) / 100 });
      return;
    }
    const limit = Math.max(0.3, voice.length ?? grip.duration);
    const duration = clamp(grip.duration + delta, 0.3, limit);
    session.patchVoice({ duration: Math.round(duration * 100) / 100 });
  };

  const endVoice = () => {
    voiceGrip.current = null;
  };

  const seekToClipTime = (sourceSeconds: number) => {
    const time = selected.start + (sourceSeconds - selected.sourceIn) / Math.max(selected.speed, 0.01);
    session.setPlayhead(time);
    onSeek(time);
  };

  const beginTrim = (event: ReactPointerEvent<HTMLSpanElement>, kind: "start" | "end") => {
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    trimRef.current = kind;
    session.beginEdit();
    seekToClipTime(kind === "start" ? selected.sourceIn : selected.sourceOut);
  };

  const moveTrim = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!trimRef.current) return;
    patchTrim(trimRef.current, timeAt(event.clientX));
  };

  const endTrim = () => {
    trimRef.current = null;
  };

  const nudgeTrim = (event: ReactKeyboardEvent<HTMLSpanElement>, kind: "start" | "end") => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" ? -0.1 : 0.1;
    session.beginEdit();
    patchTrim(
      kind,
      kind === "start" ? selected.start + delta : selected.start + selected.duration + delta,
    );
  };

  const beginClip = (event: ReactPointerEvent<HTMLButtonElement>, clip: EditorClip) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    session.selectClip(clip.id);
    dragRef.current = {
      id: clip.id,
      startX: event.clientX,
      moved: false,
      target: project.clips.findIndex((item) => item.id === clip.id),
    };
  };

  const moveClip = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 8) {
      drag.moved = true;
      // Stop playback while the order is being changed.
      onSeek(session.playhead);
    }
    if (!drag.moved) return;
    setDragging({ clipId: drag.id, dx });

    const time = timeAt(event.clientX);
    const others = project.clips.filter((clip) => clip.id !== drag.id);
    let target = others.findIndex((clip) => time < clip.start + clip.duration / 2);
    if (target === -1) target = others.length;
    drag.target = target;
    const at =
      target < others.length
        ? others[target].start
        : others.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0);
    setDropAt(at);
  };

  const finishClip = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(null);
    setDropAt(null);
    if (!drag) return;
    if (drag.moved) session.reorderClip(drag.id, drag.target);
    else seekTo(event.clientX);
  };

  const cancelClip = () => {
    dragRef.current = null;
    setDragging(null);
    setDropAt(null);
  };

  const selectedText = project.texts.find((text) => text.id === session.selectedTextId) ?? null;

  const beginTextGrip = (
    event: ReactPointerEvent<HTMLSpanElement>,
    text: EditorText,
    edge: "start" | "end",
  ) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    session.selectText(text.id);
    session.beginEdit();
    textGrip.current = {
      id: text.id,
      edge,
      x: event.clientX,
      text,
      width: laneRef.current?.getBoundingClientRect().width || 1,
    };
  };

  const moveTextGrip = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const grip = textGrip.current;
    if (!grip) return;
    const delta = ((event.clientX - grip.x) / grip.width) * span;
    const { text, edge } = grip;
    if (edge === "end") {
      const duration = clamp(text.duration + delta, 0.3, Math.max(0.3, span - text.start));
      session.patchText(grip.id, { duration: Math.round(duration * 100) / 100 });
      return;
    }
    const end = text.start + text.duration;
    const start = clamp(text.start + delta, 0, end - 0.3);
    session.patchText(grip.id, {
      start: Math.round(start * 100) / 100,
      duration: Math.round((end - start) * 100) / 100,
    });
  };

  const endTextGrip = () => {
    textGrip.current = null;
  };

  const selectedStartPct = clamp((selected.start / span) * 100, 0, 100);
  const selectedEndPct = clamp(((selected.start + selected.duration) / span) * 100, 0, 100);

  return (
    <div className="ed-timeline">
      <div
        className="ed-scroll"
        ref={scrollRef}
        onPointerDownCapture={(event) => {
          if (pins.current.size === 0) scrubBefore.current = session.playhead;
          pins.current.set(event.pointerId, event.clientX);
          if (pins.current.size === 2) beginPinch();
        }}
        onPointerMoveCapture={(event) => {
          if (!pins.current.has(event.pointerId)) return;
          pins.current.set(event.pointerId, event.clientX);
          if (pinch.current) movePinch();
        }}
        onPointerUpCapture={releasePin}
        onPointerCancelCapture={releasePin}
      >
        <div
          className="ed-lane"
          ref={laneRef}
          style={{ width: laneWidth }}
          onPointerDown={beginScrub}
          onPointerMove={moveScrub}
          onPointerUp={endScrub}
          onPointerCancel={cancelScrub}
        >
          <div className="ed-ruler" aria-hidden="true">
            {ticks.map((time) => (
              <span key={time} className="ed-tick" style={{ left: `${(time / span) * 100}%` }}>
                <i />
                {timecode(time)}
              </span>
            ))}
          </div>

          {project.audio && (
            <div className="ed-audio-row">
              <button
                type="button"
                className="ed-audio-chip"
                style={{
                  left: `${(project.audio.start / span) * 100}%`,
                  width: `${Math.max(
                    ((Math.min(project.audio.start + project.audio.duration, span) - project.audio.start) /
                      span) *
                      100,
                    12,
                  )}%`,
                }}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => session.setPanel("media")}
                title={`${project.audio.name} · ${Math.round(project.audio.volume * 100)}%`}
              >
                <Icon name="note" size={11} />
                {project.audio.name}
              </button>
            </div>
          )}

          {project.voice && (
            <div className="ed-audio-row">
              <button
                type="button"
                className="ed-audio-chip ed-voice-chip"
                style={{
                  left: `${(project.voice.start / span) * 100}%`,
                  width: `${Math.max(
                    ((Math.min(project.voice.start + project.voice.duration, span) - project.voice.start) /
                      span) *
                      100,
                    12,
                  )}%`,
                }}
                onPointerDown={(event) => beginVoice(event, "move")}
                onPointerMove={moveVoice}
                onPointerUp={endVoice}
                onPointerCancel={endVoice}
                onClick={() => {
                  // A drag moves the voice; a tap opens its panel.
                  if (voiceMoved.current) {
                    voiceMoved.current = false;
                    return;
                  }
                  session.setPanel("voice");
                }}
                title={`Voiceover · ${Math.round(project.voice.volume * 100)}%${project.voice.ducking ? " · ducking" : ""}`}
              >
                <Icon name="mic" size={11} />
                Voiceover{project.voice.ducking ? " · duck" : ""}
              </button>
              <span
                className="ed-text-grip"
                style={{ left: `${((project.voice.start + project.voice.duration) / span) * 100}%` }}
                role="slider"
                tabIndex={0}
                aria-label="Voiceover end"
                aria-valuemin={Math.round(project.voice.start * 10) / 10}
                aria-valuemax={Math.round(Math.max(0, span - project.voice.start) * 10) / 10}
                aria-valuenow={Math.round(project.voice.duration * 10) / 10}
                onPointerDown={(event) => beginVoice(event, "end")}
                onPointerMove={moveVoice}
                onPointerUp={endVoice}
                onPointerCancel={endVoice}
              />
            </div>
          )}

          {project.texts.length > 0 && (
            <div className="ed-text-row">
              {project.texts.map((text) => (
                <button
                  key={text.id}
                  type="button"
                  className={`ed-text-chip${text.id === session.selectedTextId ? " on" : ""}`}
                  style={{
                    left: `${(text.start / span) * 100}%`,
                    width: `${Math.max((text.duration / span) * 100, 9)}%`,
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => {
                    session.selectText(text.id);
                    const at = Math.min(text.start + 0.001, span);
                    session.setPlayhead(at);
                    onSeek(at);
                  }}
                  aria-pressed={text.id === session.selectedTextId}
                  title={text.text}
                >
                  {text.text || "Text"}
                </button>
              ))}
              {selectedText && (
                <>
                  <span
                    className="ed-text-grip"
                    style={{ left: `${(selectedText.start / span) * 100}%` }}
                    role="slider"
                    tabIndex={0}
                    aria-label="Caption start"
                    aria-valuemin={0}
                    aria-valuemax={Math.round((selectedText.start + selectedText.duration) * 10) / 10}
                    aria-valuenow={Math.round(selectedText.start * 10) / 10}
                    onPointerDown={(event) => beginTextGrip(event, selectedText, "start")}
                    onPointerMove={moveTextGrip}
                    onPointerUp={endTextGrip}
                    onPointerCancel={endTextGrip}
                  />
                  <span
                    className="ed-text-grip"
                    style={{ left: `${((selectedText.start + selectedText.duration) / span) * 100}%` }}
                    role="slider"
                    tabIndex={0}
                    aria-label="Caption end"
                    aria-valuemin={0}
                    aria-valuemax={Math.round(span * 10) / 10}
                    aria-valuenow={Math.round((selectedText.start + selectedText.duration) * 10) / 10}
                    onPointerDown={(event) => beginTextGrip(event, selectedText, "end")}
                    onPointerMove={moveTextGrip}
                    onPointerUp={endTextGrip}
                    onPointerCancel={endTextGrip}
                  />
                </>
              )}
            </div>
          )}

          <div className="ed-view">
            <div className="ed-track">
              {project.clips.map((clip, index) => {
                const asset = assetOf(clip);
                const frames = clipFrames(filmstrips[clip.assetId] ?? [], asset, clip);
                const leftPct = (clip.start / span) * 100;
                const widthPct = Math.max((clip.duration / span) * 100, 1.5);
                const isSelected = clip.id === session.selectedClipId;
                const isDragging = dragging?.clipId === clip.id;
                const cut = boundaryTransition(project, index);
                return (
                  <button
                    key={clip.id}
                    type="button"
                    className={`ed-clip${isSelected ? " on" : ""}${isDragging ? " dragging" : ""}`}
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      ...(isDragging ? { transform: `translateX(${dragging.dx}px)` } : {}),
                    }}
                    onPointerDown={(event) => beginClip(event, clip)}
                    onPointerMove={moveClip}
                    onPointerUp={finishClip}
                    onPointerCancel={cancelClip}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") return;
                      event.preventDefault();
                      session.selectClip(clip.id);
                      seekToClipTime(clip.sourceIn);
                    }}
                    aria-label={`Clip ${asset?.name ?? ""}, ${timecode(clip.duration)}${
                      cut ? `, ${cut.type} into the next clip` : ""
                    }`}
                    aria-pressed={isSelected}
                  >
                    <span className="ed-strip" aria-hidden="true">
                      {frames.length > 0 ? (
                        frames.map((frame, index) => (
                          <i key={index} style={{ backgroundImage: `url(${frame})` }} />
                        ))
                      ) : asset?.thumbnail || poster ? (
                        <i style={{ backgroundImage: `url(${asset?.thumbnail || poster})` }} />
                      ) : (
                        <i className="ed-strip-empty" />
                      )}
                    </span>
                    <span className="ed-clip-name">{asset?.name ?? "Clip"}</span>
                    {cut && (
                      <span
                        className={`ed-cut-stripe${cut.type === "flash" ? " flash" : ""}`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {dropAt !== null && (
              <span className="ed-drop" style={{ left: `${(dropAt / span) * 100}%` }} />
            )}

            <span
              className="ed-handle"
              style={{ left: `calc(${selectedStartPct}% - 8px)` }}
              role="slider"
              tabIndex={0}
              aria-label="Clip start"
              aria-valuemin={0}
              aria-valuemax={Math.round(span * 10) / 10}
              aria-valuenow={Math.round(selected.sourceIn * 10) / 10}
              onPointerDown={(event) => beginTrim(event, "start")}
              onPointerMove={moveTrim}
              onPointerUp={endTrim}
              onPointerCancel={endTrim}
              onKeyDown={(event) => nudgeTrim(event, "start")}
            />
            <span
              className="ed-handle"
              style={{ left: `calc(${selectedEndPct}% - 8px)` }}
              role="slider"
              tabIndex={0}
              aria-label="Clip end"
              aria-valuemin={0}
              aria-valuemax={Math.round(span * 10) / 10}
              aria-valuenow={Math.round(selected.sourceOut * 10) / 10}
              onPointerDown={(event) => beginTrim(event, "end")}
              onPointerMove={moveTrim}
              onPointerUp={endTrim}
              onPointerCancel={endTrim}
              onKeyDown={(event) => nudgeTrim(event, "end")}
            />

            <span className="ed-playhead" style={{ left: `${playPct}%` }}>
              <i />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
