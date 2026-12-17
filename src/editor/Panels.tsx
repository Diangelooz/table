import { Icon } from "../ui";
import {
  applyLookPatch,
  applyTransition,
  boundaryTransition,
  DEFAULT_LOOK,
  LOOK_PRESETS,
  lookIsDefault,
  projectDuration,
  timecode,
  TRANSITION_PRESETS,
} from "./project";
import type { EditorSession } from "./store";
import type {
  EditorAsset,
  EditorAudio,
  EditorClip,
  EditorLook,
  EditorText,
  EditorTransition,
  EditorVoice,
} from "./types";
import { CAPTION_STYLES, styleFields, styleIdOf, type CaptionStyleId } from "./textStyles";
import { CAPTION_LANGUAGES, type CaptionOptions } from "./captions";

const SPEEDS = [0.5, 1, 2] as const;
const TEXT_COLORS = ["#FFFFFF", "#111114", "#FF5A1F", "#FFD166", "#7BD389", "#FF6B6B"];

export function MediaPanel({
  assets,
  clips,
  selectedClipId,
  filmstrips,
  importing,
  onImport,
  onDrop,
  onSelectClip,
  audio,
  musicBusy,
  playhead,
  total,
  onPickMusic,
  onPatchAudio,
  onRemoveAudio,
  onBeginEdit,
}: {
  assets: EditorAsset[];
  clips: EditorClip[];
  selectedClipId: string | null;
  filmstrips: Record<string, string[]>;
  importing: boolean;
  onImport: () => void;
  onDrop: (files: FileList) => void;
  onSelectClip: (clipId: string, start: number) => void;
  audio: EditorAudio | null;
  musicBusy: boolean;
  playhead: number;
  total: number;
  onPickMusic: () => void;
  onPatchAudio: (patch: Partial<EditorAudio>) => void;
  onRemoveAudio: () => void;
  onBeginEdit: () => void;
}) {
  const clipTotal = clips.reduce((sum, clip) => sum + clip.duration, 0);

  return (
    <div
      className="ed-media"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (event.dataTransfer.files?.length) onDrop(event.dataTransfer.files);
      }}
    >
      <button className="ed-import" onClick={onImport} disabled={importing}>
        <span className="ed-import-icon">
          <Icon name={importing ? "clock" : "plus"} size={18} />
        </span>
        <span className="ed-import-copy">
          <strong>{importing ? "Reading clips…" : "Import clips"}</strong>
          <small>From your phone</small>
        </span>
      </button>

      <ul className="ed-assets">
        {assets.map((asset) => {
          const clip = clips.find((item) => item.assetId === asset.id);
          if (!clip) return null;
          const selected = clip.id === selectedClipId;
          const thumb = asset.thumbnail || filmstrips[asset.id]?.[0];
          return (
            <li key={asset.id}>
              <button
                type="button"
                className={`ed-asset${selected ? " on" : ""}`}
                onClick={() => onSelectClip(clip.id, clip.start)}
                aria-pressed={selected}
              >
                <span
                  className="ed-asset-thumb"
                  style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
                >
                  {!thumb && <Icon name="video" size={22} />}
                  <i>{timecode(clip.duration)}</i>
                </span>
                <span className="ed-asset-copy">
                  <strong>{asset.name}</strong>
                  <small>
                    {asset.width} × {asset.height}
                  </small>
                </span>
                {selected && (
                  <span className="ed-asset-check" aria-label="Selected">
                    <Icon name="check" size={13} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <p className="ed-panel-note">
        {assets.length} {assets.length === 1 ? "clip" : "clips"} · {timecode(clipTotal)}
      </p>

      <div className="ed-sound">
        <span className="ed-prop-title">Soundtrack</span>
        {audio ? (
          <div className="ed-sound-card">
            <div className="ed-sound-head">
              <Icon name="note" size={15} />
              <strong>{audio.name}</strong>
              <button
                type="button"
                className="ed-sound-remove"
                aria-label="Remove soundtrack"
                onClick={onRemoveAudio}
              >
                <Icon name="trash" size={14} />
              </button>
            </div>
            <div className="ed-prop-row">
              <span>Volume</span>
              <input
                className="ed-range"
                type="range"
                min={0}
                max={100}
                value={Math.round(audio.volume * 100)}
                aria-label="Music volume"
                onPointerDown={onBeginEdit}
                onChange={(event) => onPatchAudio({ volume: Number(event.currentTarget.value) / 100 })}
              />
              <b>{Math.round(audio.volume * 100)}%</b>
            </div>
            <small className="ed-sound-meta">
              {timecode(audio.start)} · {timecode(Math.min(audio.duration, Math.max(0, total - audio.start)))}
            </small>
            <button
              className="ed-action"
              onClick={() => {
                onBeginEdit();
                onPatchAudio({ start: Math.min(playhead, Math.max(0, total - 0.5)) });
              }}
            >
              <Icon name="stepForward" size={16} />
              Start at playhead
            </button>
          </div>
        ) : (
          <button className="ed-import" onClick={onPickMusic} disabled={musicBusy}>
            <span className="ed-import-icon">
              <Icon name={musicBusy ? "clock" : "note"} size={18} />
            </span>
            <span className="ed-import-copy">
              <strong>{musicBusy ? "Reading music…" : "Add music"}</strong>
              <small>From your phone</small>
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

/** The voice track: level, ducking, and a way to take it off the timeline. */
export function VoicePanel({
  voice,
  total,
  playhead,
  onBeginEdit,
  onPatch,
  onRemove,
}: {
  voice: EditorVoice;
  total: number;
  playhead: number;
  onBeginEdit: () => void;
  onPatch: (patch: Partial<EditorVoice>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="ed-media">
      <div className="ed-sound">
        <span className="ed-prop-title">Voiceover</span>
        <div className="ed-sound-card">
          <div className="ed-sound-head">
            <Icon name="mic" size={15} />
            <strong>Your voice</strong>
            <button
              type="button"
              className="ed-sound-remove"
              aria-label="Remove voiceover"
              onClick={onRemove}
            >
              <Icon name="trash" size={14} />
            </button>
          </div>
          <div className="ed-prop-row">
            <span>Volume</span>
            <input
              className="ed-range"
              type="range"
              min={0}
              max={100}
              value={Math.round(voice.volume * 100)}
              aria-label="Voice volume"
              onPointerDown={onBeginEdit}
              onChange={(event) => onPatch({ volume: Number(event.currentTarget.value) / 100 })}
            />
            <b>{Math.round(voice.volume * 100)}%</b>
          </div>
          <small className="ed-sound-meta">
            {timecode(voice.start)} · {timecode(Math.min(voice.duration, Math.max(0, total - voice.start)))}
          </small>
          <button
            type="button"
            className="ed-action"
            onClick={() => {
              onBeginEdit();
              onPatch({ start: Math.min(playhead, Math.max(0, total - 0.5)) });
            }}
          >
            <Icon name="stepForward" size={16} />
            Start at playhead
          </button>
          <button
            type="button"
            className={`ed-action${voice.ducking ? " on" : ""}`}
            aria-pressed={voice.ducking}
            onClick={() => {
              onBeginEdit();
              onPatch({ ducking: !voice.ducking });
            }}
          >
            <Icon name="sliders" size={16} />
            {voice.ducking ? "Ducking on" : "Ducking off"}
          </button>
          {voice.ducking && (
            <div className="ed-voice-levels">
              {[
                { id: "light", label: "Light", level: 0.5 },
                { id: "medium", label: "Medium", level: 0.25 },
                { id: "strong", label: "Strong", level: 0.1 },
              ].map((choice) => {
                const active = Math.abs((voice.duckLevel ?? 0.25) - choice.level) < 0.01;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    className={`ed-action${active ? " on" : ""}`}
                    aria-pressed={active}
                    onClick={() => {
                      onBeginEdit();
                      onPatch({ duckLevel: choice.level });
                    }}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Compact caption controls that sit above the timeline, so the stage stays
 * visible and the words can be dragged into place while editing them.
 */
/** The three one-tap looks, shared by the text sheet and the text bar. */
export function StyleChips({
  value,
  onPick,
}: {
  value: CaptionStyleId | null;
  onPick: (id: CaptionStyleId) => void;
}) {
  return (
    <div className="ed-styles" role="group" aria-label="Caption style">
      {CAPTION_STYLES.map((style) => (
        <button
          key={style.id}
          type="button"
          className={`ed-style${value === style.id ? " on" : ""}`}
          onClick={() => onPick(style.id)}
          aria-pressed={value === style.id}
        >
          {style.label}
        </button>
      ))}
    </div>
  );
}

export function TextBar({ session, text }: { session: EditorSession; text: EditorText }) {
  const total = session.project ? projectDuration(session.project) : 0;
  const edit = (value: Partial<EditorText>) => {
    session.beginEdit();
    session.patchText(text.id, value);
  };
  const step = (size: number) => Math.round(Math.min(0.16, Math.max(0.03, size)) * 100) / 100;

  return (
    <div className="ed-textbar" role="region" aria-label="Selected text">
      <div className="ed-textbar-row">
        <textarea
          className="ed-textbar-area"
          value={text.text}
          rows={1}
          maxLength={140}
          aria-label="Text content"
          onFocus={() => session.beginEdit()}
          onChange={(event) => session.patchText(text.id, { text: event.currentTarget.value })}
        />
        <button className="ed-textbar-done" onClick={() => session.selectText(null)}>
          Done
        </button>
      </div>
      <StyleChips
        value={styleIdOf(text)}
        onPick={(id) => {
          session.beginEdit();
          session.patchText(text.id, styleFields(id));
        }}
      />
      <div className="ed-textbar-row">
        <span className="ed-swatches">
          {TEXT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={`ed-swatch${text.color === color ? " on" : ""}`}
              style={{ background: color }}
              onClick={() => edit({ color })}
              aria-label={`Text colour ${color}`}
              aria-pressed={text.color === color}
            />
          ))}
        </span>
        <span className="ed-size">
          <button
            aria-label="Smaller text"
            onClick={() => edit({ size: step(text.size - 0.01) })}
            disabled={text.size <= 0.03}
          >
            −
          </button>
          <b>{Math.round(text.size * 100)}</b>
          <button
            aria-label="Bigger text"
            onClick={() => edit({ size: step(text.size + 0.01) })}
            disabled={text.size >= 0.16}
          >
            +
          </button>
        </span>
        <button
          type="button"
          className={`ed-textbar-tool${text.plate ? " on" : ""}`}
          aria-label={text.plate ? "Backing on" : "Backing off"}
          title="Backing behind the words"
          aria-pressed={text.plate}
          onClick={() => edit({ plate: !text.plate })}
        >
          <Icon name="filter" size={15} />
        </button>
        <button
          type="button"
          className={`ed-textbar-tool${text.highlight ? " on" : ""}`}
          aria-label="Highlight the word"
          title="Highlight the word"
          aria-pressed={Boolean(text.highlight)}
          onClick={() => edit({ highlight: !text.highlight })}
        >
          <Icon name="sparkle" size={15} />
        </button>
        <button
          type="button"
          className="ed-textbar-tool"
          aria-label="Start at playhead"
          title="Start at playhead"
          onClick={() => edit({ start: Math.min(session.playhead, Math.max(0, total - 0.3)) })}
        >
          <Icon name="stepForward" size={15} />
        </button>
        <button
          type="button"
          className="ed-textbar-tool"
          aria-label="Delete text"
          title="Delete text"
          onClick={() => session.deleteText(text.id)}
        >
          <Icon name="trash" size={15} />
        </button>
      </div>
    </div>
  );
}

export function PropertiesPanel({
  session,
  asset,
  poster,
  canEdit,
  onCover,
  onRetake,
}: {
  session: EditorSession;
  asset: EditorAsset;
  poster?: string;
  canEdit: boolean;
  onCover: () => void;
  onRetake: () => void;
}) {
  const clip = session.clip;
  const project = session.project;
  if (!project || !clip) {
    return <p className="ed-panel-note">Select a clip first.</p>;
  }

  const changeSpeed = (speed: number) => {
    session.beginEdit();
    session.patchClip(clip.id, { speed });
  };

  const reset = () => {
    session.beginEdit();
    session.patchClip(clip.id, { sourceIn: 0, sourceOut: asset.duration, speed: 1 });
  };

  return (
    <div className="ed-props">
      <div className="ed-prop-group">
        <span className="ed-prop-title">Clip</span>
        <div className="ed-prop-row">
          <span>Length</span>
          <b>{timecode(clip.duration)}</b>
        </div>
        <div className="ed-prop-row">
          <span>Trim in / out</span>
          <b>
            {clip.sourceIn.toFixed(1)}s / {clip.sourceOut.toFixed(1)}s
          </b>
        </div>
        <div className="ed-prop-row">
          <span>Volume</span>
          <input
            className="ed-range"
            type="range"
            min={0}
            max={100}
            value={Math.round(clip.volume * 100)}
            aria-label="Clip volume"
            onPointerDown={() => session.beginEdit()}
            onChange={(event) =>
              session.patchClip(clip.id, { volume: Number(event.currentTarget.value) / 100 })
            }
          />
          <b>{Math.round(clip.volume * 100)}%</b>
        </div>
        <div className="ed-prop-row">
          <span>Speed</span>
          <span className="ed-speed">
            {SPEEDS.map((value) => (
              <button
                key={value}
                className={clip.speed === value ? "on" : ""}
                onClick={() => changeSpeed(value)}
                aria-pressed={clip.speed === value}
              >
                {value}x
              </button>
            ))}
          </span>
        </div>
        <div className="ed-prop-actions">
          <button className="ed-action" onClick={onCover}>
            <Icon name="camera" size={16} />
            {poster ? "Cover set" : "Use frame as cover"}
          </button>
          <button className="ed-action" onClick={reset}>
            <Icon name="repost" size={16} />
            Reset trim and speed
          </button>
          <button className="ed-action" onClick={onRetake}>
            <Icon name="video" size={16} />
            Film again
          </button>
        </div>
      </div>

      <div className="ed-prop-group">
        <span className="ed-prop-title">Project</span>
        <div className="ed-prop-row">
          <span>Output</span>
          <b>1080 × 1920 · 9:16</b>
        </div>
        <div className="ed-prop-row">
          <span>Source of this clip</span>
          <b>
            {asset.width} × {asset.height}
          </b>
        </div>
        <div className="ed-prop-row">
          <span>Clips</span>
          <b>{project.clips.length}</b>
        </div>
        <div className="ed-prop-row">
          <span>Total length</span>
          <b>{timecode(projectDuration(project))}</b>
        </div>
        <div className="ed-prop-row">
          <span>Tracks</span>
          <b>{project.tracks.length}</b>
        </div>
      </div>

      {!canEdit && (
        <p className="ed-panel-note">Preview only. This browser can't export.</p>
      )}
    </div>
  );
}

/** Per-clip colour grade, kept out of Properties so it has its own tool. */
export function FiltersPanel({ session }: { session: EditorSession }) {
  const clip = session.clip;
  const project = session.project;
  if (!project) {
    return <p className="ed-panel-note">Add a clip first.</p>;
  }
  if (!clip) {
    return <p className="ed-panel-note">Select a clip first.</p>;
  }

  const look: EditorLook = clip.look ?? DEFAULT_LOOK;
  const changeLook = (patch: Partial<EditorLook>) => {
    session.beginEdit();
    session.patchClip(clip.id, { look: applyLookPatch(look, patch) });
  };
  const grade = (value: number) => Math.round(value * 100);
  const index = project.clips.findIndex((item) => item.id === clip.id) + 1;

  return (
    <div className="ed-filters">
      <div className="ed-filters-head">
        <span className="ed-filters-for">
          Clip {index} of {project.clips.length}
        </span>
      </div>
      <div className="ed-looks">
        {LOOK_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={look.preset === preset.id ? "on" : ""}
            aria-pressed={look.preset === preset.id}
            onClick={() => changeLook(preset.look)}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="ed-prop-row">
        <span>Brightness</span>
        <input
          className="ed-range"
          type="range"
          min={50}
          max={160}
          value={grade(look.brightness)}
          aria-label="Brightness"
          onPointerDown={() => session.beginEdit()}
          onChange={(event) => changeLook({ brightness: Number(event.currentTarget.value) / 100 })}
        />
        <b>{grade(look.brightness)}%</b>
      </div>
      <div className="ed-prop-row">
        <span>Contrast</span>
        <input
          className="ed-range"
          type="range"
          min={50}
          max={160}
          value={grade(look.contrast)}
          aria-label="Contrast"
          onPointerDown={() => session.beginEdit()}
          onChange={(event) => changeLook({ contrast: Number(event.currentTarget.value) / 100 })}
        />
        <b>{grade(look.contrast)}%</b>
      </div>
      <div className="ed-prop-row">
        <span>Colour</span>
        <input
          className="ed-range"
          type="range"
          min={0}
          max={200}
          value={grade(look.saturation)}
          aria-label="Saturation"
          onPointerDown={() => session.beginEdit()}
          onChange={(event) => changeLook({ saturation: Number(event.currentTarget.value) / 100 })}
        />
        <b>{grade(look.saturation)}%</b>
      </div>
      <div className="ed-prop-actions">
        <button
          className="ed-action"
          onClick={() => changeLook({ ...DEFAULT_LOOK })}
          disabled={lookIsDefault(look)}
        >
          <Icon name="repost" size={16} />
          Reset look
        </button>
      </div>
    </div>
  );
}

/** Text tool: one caption by hand, in the chosen look. */
export function TextPanel({
  style,
  onStyle,
  onAdd,
}: {
  style: CaptionStyleId;
  onStyle: (id: CaptionStyleId) => void;
  onAdd: () => void;
}) {
  return (
    <div className="ed-textpanel">
      <StyleChips value={style} onPick={onStyle} />
      <button className="ed-action" onClick={onAdd}>
        <Icon name="text" size={16} />
        Add text
      </button>
    </div>
  );
}

/** Captions tool: words from the spoken audio, in the chosen look. */
export function CaptionsPanel({
  status,
  error,
  options,
  onOptions,
  onCaptions,
  onCancel,
  hasVoice,
  source,
  onSource,
}: {
  status: string | null;
  error: string | null;
  options: CaptionOptions;
  onOptions: (next: Partial<CaptionOptions>) => void;
  onCaptions: () => void;
  onCancel: () => void;
  hasVoice: boolean;
  source: "clip" | "voice";
  onSource: (source: "clip" | "voice") => void;
}) {
  const running = status !== null;
  return (
    <div className="ed-textpanel">
      <StyleChips value={options.style} onPick={(id) => onOptions({ style: id })} />
      <div className="ed-capopts">
        <label className="ed-capopt">
          <span>Words in</span>
          <select
            value={options.language}
            aria-label="Caption language"
            onChange={(event) => onOptions({ language: event.currentTarget.value })}
          >
            {CAPTION_LANGUAGES.map((language) => (
              <option key={language.id} value={language.id}>
                {language.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`ed-capopt${options.quality === "better" ? " on" : ""}`}
          aria-pressed={options.quality === "better"}
          onClick={() => onOptions({ quality: options.quality === "better" ? "fast" : "better" })}
        >
          {options.quality === "better" ? "Better words" : "Fast words"}
        </button>
        <button
          type="button"
          className={`ed-capopt${options.highlight ? " on" : ""}`}
          aria-pressed={options.highlight}
          onClick={() => onOptions({ highlight: !options.highlight })}
        >
          Highlight word
        </button>
      </div>
      {hasVoice && (
        <div className="ed-prop-actions">
          <button
            type="button"
            className={`ed-action${source === "clip" ? " on" : ""}`}
            aria-pressed={source === "clip"}
            onClick={() => onSource("clip")}
          >
            Clip sound
          </button>
          <button
            type="button"
            className={`ed-action${source === "voice" ? " on" : ""}`}
            aria-pressed={source === "voice"}
            onClick={() => onSource("voice")}
          >
            Voiceover
          </button>
        </div>
      )}
      <button className="ed-action" onClick={onCaptions} disabled={running}>
        <Icon name="sparkle" size={16} />
        {status ?? "Auto captions"}
      </button>
      {running && (
        <button className="ed-action" onClick={onCancel}>
          <Icon name="close" size={16} />
          Cancel
        </button>
      )}
      {error && <p className="ed-panel-note">{error}</p>}
      <p className="ed-panel-note">On this phone. Nothing is uploaded.</p>
    </div>
  );
}

/**
 * The transition picker: a small card that floats over the stage, so the clip
 * stays visible and the screen is not dimmed.
 */
export function TransitionsPopover({
  session,
  filmstrips,
  onClose,
}: {
  session: EditorSession;
  filmstrips: Record<string, string[]>;
  onClose: () => void;
}) {
  const project = session.project;
  const clip = session.clip;
  const index = project && clip ? project.clips.findIndex((item) => item.id === clip.id) : -1;
  const next = project && index >= 0 ? project.clips[index + 1] : undefined;
  const transition = applyTransition(clip?.transition);
  const fitted = project && index >= 0 ? boundaryTransition(project, index) : null;
  const thumb = next
    ? filmstrips[next.assetId]?.[0] ??
      project?.assets.find((asset) => asset.id === next.assetId)?.thumbnail
    : undefined;

  const change = (patch: Partial<EditorTransition>) => {
    if (!clip) return;
    session.beginEdit();
    session.patchClip(clip.id, { transition: applyTransition({ ...transition, ...patch }) });
  };

  return (
    <div className="ed-trans" role="dialog" aria-label="Transition">
      <header className="ed-trans-head">
        <span>{next ? `Clip ${index + 1} to ${index + 2}` : "Transition"}</span>
        <button className="ed-trans-done" onClick={onClose} aria-label="Done">
          <Icon name="check" size={20} />
        </button>
      </header>

      {!clip || !next ? (
        <p className="ed-trans-empty">
          {clip ? "No cut after the last clip." : "Select a clip first."}
        </p>
      ) : (
        <>
          <div className="ed-trans-grid">
            {TRANSITION_PRESETS.map((item) => {
              const on = transition.type === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`ed-trans-tile${on ? " on" : ""}`}
                  aria-pressed={on}
                  onClick={() => change({ type: item.id })}
                >
                  <span className={`ed-trans-thumb ed-trans-${item.id}`}>
                    {item.id === "none" ? (
                      <span className="ed-trans-ban" aria-hidden="true" />
                    ) : (
                      <span
                        className="ed-trans-frame"
                        style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
                      />
                    )}
                  </span>
                  <span className="ed-trans-label">{item.label}</span>
                </button>
              );
            })}
          </div>
          <div className="ed-prop-row ed-trans-len">
            <span>Length</span>
            <input
              className="ed-range"
              type="range"
              min={2}
              max={15}
              value={Math.round(transition.duration * 10)}
              disabled={transition.type === "none"}
              aria-label="Transition length"
              onPointerDown={() => session.beginEdit()}
              onChange={(event) => change({ duration: Number(event.currentTarget.value) / 10 })}
            />
            <b>{transition.duration.toFixed(1)}s</b>
          </div>
          {fitted && fitted.duration < transition.duration && (
            <p className="ed-trans-empty">Shortened to {fitted.duration.toFixed(1)}s.</p>
          )}
        </>
      )}
    </div>
  );
}
