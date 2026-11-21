export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}K`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export function priceLabel(p: number): string {
  return "$".repeat(p);
}

export function scaleQty(qty: number | null, factor: number): string {
  if (qty === null) return "";
  const v = qty * factor;
  if (v === 0) return "";
  const rounded = Math.round(v * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  const fractions = ["", "¼", "½", "¾"];
  const whole = Math.floor(rounded);
  const frac = rounded - whole;
  const idx = Math.round(frac * 4);
  if (idx === 0) return String(whole);
  if (idx === 4) return String(whole + 1);
  return `${whole === 0 ? "" : whole}${fractions[idx]}`;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
