/**
 * Real location: ask the browser for coordinates, then turn those coordinates
 * into a human label like "Brooklyn, NY" so the rest of the app (nearby feed,
 * spots, post location tags) keeps working with plain city names.
 *
 * Two paths, because the app runs in two places:
 *  - a normal tab  -> the browser permission prompt, then precise coordinates
 *  - inside a preview iframe -> browsers block geolocation silently, so we fall
 *    back to the network's approximate area instead of failing with nothing.
 */

export interface Coords {
  lat: number;
  lng: number;
}

export interface Located {
  coords: Coords;
  label: string | null;
  /** ISO country code, used to pick the units that country uses. */
  country: string | null;
  /** True when the area came from the network rather than the device GPS. */
  approximate: boolean;
}

export interface Place {
  label: string | null;
  country: string | null;
}

/** Shown when we have coordinates but could not name the area. */
export function coordsLabel(coords: Coords): string {
  return `${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)}`;
}

/** Embedded previews often block geolocation without ever showing a prompt. */
function inEmbeddedFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** Carries the browser's error code so the caller can tell "Block" from "no fix". */
class GeoError extends Error {
  constructor(
    message: string,
    readonly code: number
  ) {
    super(message);
  }
}

function messageFor(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return "Location is blocked. Allow it in your browser settings, or enter a city instead.";
  }
  if (error.code === error.POSITION_UNAVAILABLE) {
    return "Your device couldn't work out where it is. Enter a city instead.";
  }
  return "Location took too long. Try again, or enter a city instead.";
}

/** Opens the browser permission prompt and resolves with the coordinates. */
export function requestCoords(): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new GeoError("This browser can't share your location. Enter a city instead.", 0));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({ lat: position.coords.latitude, lng: position.coords.longitude });
      },
      (error) => reject(new GeoError(messageFor(error), error.code)),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  });
}

/**
 * Our own deadline. A blocked iframe can leave getCurrentPosition pending
 * forever, ignoring its own timeout option.
 */
function withTimeout<T>(task: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    task.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(message));
      }
    );
  });
}

interface ReverseGeocode {
  latitude?: number;
  longitude?: number;
  city?: string;
  locality?: string;
  principalSubdivision?: string;
  principalSubdivisionCode?: string;
  countryCode?: string;
}

const REVERSE_URL = "https://api.bigdatacloud.net/data/reverse-geocode-client";

async function lookup(params: string): Promise<ReverseGeocode | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(`${REVERSE_URL}?${params}&localityLanguage=en`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return (await response.json()) as ReverseGeocode;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

function nameArea(data: ReverseGeocode): string | null {
  const area = (data.locality || data.city || "").trim();
  const region = regionLabel(data);
  if (area && region) return `${area}, ${region}`;
  return area || region || null;
}

/**
 * Free, keyless reverse geocoding (BigDataCloud's client endpoint, which is
 * built for browser use). Returns null rather than throwing: an unnamed area
 * should never block turning location on.
 */
export async function describeCoords(coords: Coords): Promise<Place> {
  const data = await lookup(`latitude=${coords.lat}&longitude=${coords.lng}`);
  return { label: data ? nameArea(data) : null, country: data?.countryCode ?? null };
}

/**
 * Approximate location from the network. Same free endpoint with no
 * coordinates, which makes it answer from the caller's IP. Used only where the
 * browser refuses to ask for permission at all (embedded previews), after the
 * person has explicitly tapped "Allow location".
 */
export async function networkLocation(): Promise<Located | null> {
  const data = await lookup("");
  if (!data || typeof data.latitude !== "number" || typeof data.longitude !== "number") return null;

  const coords = { lat: data.latitude, lng: data.longitude };
  return {
    coords,
    label: nameArea(data) ?? coordsLabel(coords),
    country: data.countryCode ?? null,
    approximate: true,
  };
}

/** The one call the UI makes. Never hangs, and never stays silent. */
export async function locate(): Promise<Located> {
  // Inside an embedded preview the prompt can never appear, so don't wait for it.
  if (!inEmbeddedFrame()) {
    try {
      const coords = await withTimeout(
        requestCoords(),
        6000,
        "Location took too long. Try again, or enter a city instead."
      );
      const place = await describeCoords(coords);
      return { coords, label: place.label, country: place.country, approximate: false };
    } catch (error) {
      // A deliberate "Block" is respected. Anything else, a browser that never
      // shows the prompt, no GPS fix, a timeout, falls back to the network area
      // rather than leaving the person stuck.
      if (error instanceof GeoError && error.code === 1) throw error;
    }
  }

  const approximate = await networkLocation();
  if (approximate) return approximate;
  throw new Error("We couldn't work out your area. Enter a city instead.");
}

function regionLabel(data: ReverseGeocode): string {
  const code = data.principalSubdivisionCode ?? "";
  // "US-NY" -> "NY" matches the app's existing labels. Elsewhere the full
  // name reads better than codes like "GB-ENG".
  if (data.countryCode === "US" && code.includes("-")) {
    return code.split("-").pop()?.trim() ?? "";
  }
  return (data.principalSubdivision || "").trim();
}
