import type { EditorText } from "./types";

/** One-tap looks for captions, so size, colour and place stay consistent. */
export type CaptionStyleId = "bold" | "small" | "plain";

interface CaptionStyle {
  id: CaptionStyleId;
  label: string;
  size: number;
  y: number;
  plate: boolean;
  color: string;
  weight: number;
}

export const CAPTION_STYLES: CaptionStyle[] = [
  { id: "bold", label: "Bold", size: 0.075, y: 0.8, plate: true, color: "#FFFFFF", weight: 800 },
  { id: "small", label: "Small top", size: 0.038, y: 0.1, plate: false, color: "#FFFFFF", weight: 700 },
  { id: "plain", label: "Plain", size: 0.05, y: 0.8, plate: false, color: "#FFFFFF", weight: 400 },
];

export const DEFAULT_CAPTION_STYLE: CaptionStyleId = "bold";

/** Colour of the word being spoken. */
export const HIGHLIGHT_WORD_COLOR = "#FF5A1F";

function styleById(id: CaptionStyleId): CaptionStyle {
  return CAPTION_STYLES.find((style) => style.id === id) ?? CAPTION_STYLES[0];
}

/** The fields a style sets. Timing and the horizontal place stay as they are. */
export function styleFields(id: CaptionStyleId): Partial<EditorText> {
  const style = styleById(id);
  return {
    size: style.size,
    y: style.y,
    plate: style.plate,
    color: style.color,
    weight: style.weight,
  };
}

/** Which word is being spoken, from 0 to 1 through the caption. */
export function activeWord(text: string, progress: number): number {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return -1;
  const total = words.reduce((count, word) => count + word.length + 1, 0);
  const at = Math.min(0.999, Math.max(0, progress)) * total;
  let active = 0;
  let seen = 0;
  words.forEach((word, index) => {
    if (at >= seen) active = index;
    seen += word.length + 1;
  });
  return active;
}

/** The style a caption already looks like, or null after a hand change. */
export function styleIdOf(text: EditorText): CaptionStyleId | null {
  const match = CAPTION_STYLES.find(
    (style) =>
      Math.abs(style.size - text.size) < 0.004 &&
      Math.abs(style.y - text.y) < 0.02 &&
      style.plate === text.plate &&
      style.weight === (text.weight ?? 700),
  );
  return match?.id ?? null;
}
