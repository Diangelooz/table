/**
 * Unit preferences. Stored data stays canonical, kilometres for distance and
 * whatever units a recipe was written in, so switching a preference only
 * changes how an amount is shown, never the saved recipe.
 */

export type DistanceUnit = "imperial" | "metric";
export type RecipeUnit = "imperial" | "metric";
export type TemperatureUnit = "fahrenheit" | "celsius";

export interface Units {
  distance: DistanceUnit;
  recipes: RecipeUnit;
  temperature: TemperatureUnit;
}

export const METRIC: Units = { distance: "metric", recipes: "metric", temperature: "celsius" };

/** Countries where road distances are miles, cups are used, or °F is the norm. */
const MILE_COUNTRIES = new Set(["US", "GB", "LR", "MM"]);
const CUP_COUNTRIES = new Set(["US", "LR", "MM"]);
const FAHRENHEIT_COUNTRIES = new Set(["US", "BS", "BZ", "KY", "PW", "FM", "MH", "LR"]);

/** The three choices a country implies, or null when we don't know it. */
export function unitsForCountry(code: string | null | undefined): Units | null {
  const country = (code ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return null;
  return {
    distance: MILE_COUNTRIES.has(country) ? "imperial" : "metric",
    recipes: CUP_COUNTRIES.has(country) ? "imperial" : "metric",
    temperature: FAHRENHEIT_COUNTRIES.has(country) ? "fahrenheit" : "celsius",
  };
}

/** Region subtag of a locale, e.g. "en-GB" or "sr-Latn-RS" -> "GB" / "RS". */
function regionOf(locale: string): string | null {
  const parts = locale.split(/[-_]/);
  const region = parts.slice(1).find((part) => /^[A-Za-z]{2}$/.test(part));
  return region ? region.toUpperCase() : null;
}

/** Country from the browser's locale settings, when it names one. */
export function deviceCountry(): string | null {
  if (typeof navigator === "undefined") return null;
  const locales = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
  for (const locale of locales) {
    const country = regionOf(locale);
    if (country) return country;
  }
  return null;
}

/**
 * Starting point before we know where someone is: their device's region, and
 * metric everywhere we can't tell (most of the world cooks and drives metric).
 */
export function deviceUnits(): Units {
  return unitsForCountry(deviceCountry()) ?? METRIC;
}

/** Short label for settings summaries, e.g. "mi · cups · °F". */
export function unitsSummary(units: Units): string {
  return [
    units.distance === "imperial" ? "mi" : "km",
    units.recipes === "imperial" ? "cups" : "grams",
    units.temperature === "fahrenheit" ? "°F" : "°C",
  ].join(" · ");
}

function trim(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function kmToMiles(km: number): number {
  return km / 1.609344;
}

export function milesToKm(miles: number): number {
  return miles * 1.609344;
}

/** "5 km", "3.1 mi", "800 m", never a bare number. */
export function distanceLabel(km: number, unit: DistanceUnit): string {
  if (unit === "metric") {
    if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
    return `${trim(km)} km`;
  }
  const miles = kmToMiles(km);
  if (miles < 0.1) return `${Math.round(miles * 5280)} ft`;
  return `${trim(miles)} mi`;
}

/** Kitchen conversions, rounded the way recipe writers round them. */
const VOLUME_ML: Record<string, number> = {
  tsp: 5,
  tbsp: 15,
  cup: 240,
  cups: 240,
  "fl oz": 30,
  pint: 473,
  quart: 946,
  qt: 946,
  gallon: 3785,
};
const WEIGHT_G: Record<string, number> = { oz: 28, lb: 454 };

function convertAmount(qty: number, unit: string, system: RecipeUnit): { qty: number; unit: string } {
  const key = unit.toLowerCase();

  if (system === "imperial") {
    if (key === "g" || key === "kg") {
      const grams = key === "kg" ? qty * 1000 : qty;
      return grams >= 454 ? { qty: grams / 454, unit: "lb" } : { qty: grams / 28, unit: "oz" };
    }
    if (key === "ml" || key === "l") {
      const ml = key === "l" ? qty * 1000 : qty;
      if (ml >= 60) return { qty: ml / 240, unit: "cup" };
      if (ml >= 15) return { qty: ml / 15, unit: "tbsp" };
      return { qty: ml / 5, unit: "tsp" };
    }
    return { qty, unit };
  }

  const ml = VOLUME_ML[key];
  if (ml) return { qty: qty * ml, unit: "ml" };
  const grams = WEIGHT_G[key];
  if (grams) return { qty: qty * grams, unit: "g" };
  return { qty, unit };
}

function metricText(value: number): string {
  const rounded = value >= 100 ? Math.round(value / 5) * 5 : Math.round(value * 10) / 10;
  return String(rounded);
}

function imperialText(value: number): string {
  const whole = Math.floor(value);
  const quarters = Math.round((value - whole) * 4);
  if (quarters === 0) return String(whole);
  if (quarters === 4) return String(whole + 1);
  const fraction = ["", "¼", "½", "¾"][quarters];
  return `${whole === 0 ? "" : whole}${fraction}`;
}

export interface ShownAmount {
  qty: string;
  unit: string;
}

/** Ingredient amount in the chosen system, already scaled for servings. */
export function shownAmount(qty: number | null, unit: string, factor: number, system: RecipeUnit): ShownAmount {
  if (qty === null) return { qty: "", unit };
  const converted = convertAmount(qty * factor, unit, system);
  return {
    qty: system === "metric" ? metricText(converted.qty) : imperialText(converted.qty),
    unit: converted.qty > 1 && converted.unit === "cup" ? "cups" : converted.unit,
  };
}

/** One line of a grocery list: "1½ cups flour". */
export function ingredientLine(
  qty: number | null,
  unit: string,
  item: string,
  factor: number,
  system: RecipeUnit
): string {
  const amount = shownAmount(qty, unit, factor, system);
  return [amount.qty, amount.unit, item].filter(Boolean).join(" ");
}

/**
 * Rewrites oven and oil temperatures in recipe steps. Text like
 * "165°C / 330°F" keeps the figure the cook asked for; a lone figure is
 * converted.
 */
export function formatTemperature(text: string, unit: TemperatureUnit): string {
  return text.replace(
    /(\d+(?:\.\d+)?)\s*°\s*([CF])(?:\s*(?:\/|or)\s*(\d+(?:\.\d+)?)\s*°\s*([CF]))?/gi,
    (whole, rawA: string, scaleA: string, rawB: string | undefined) => {
      const first = Number(rawA);
      if (Number.isNaN(first)) return whole;
      const celsius = scaleA.toUpperCase() === "C" ? first : rawB ? Number(rawB) : ((first - 32) * 5) / 9;
      const fahrenheit = scaleA.toUpperCase() === "F" ? first : rawB ? Number(rawB) : (first * 9) / 5 + 32;
      return unit === "celsius" ? `${Math.round(celsius)}°C` : `${Math.round(fahrenheit)}°F`;
    }
  );
}
