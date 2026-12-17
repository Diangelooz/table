import { supabase } from "./supabase";

export type PushState = "on" | "off" | "blocked" | "unsupported" | "unconfigured";

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    typeof Notification !== "undefined"
  );
}

export function vapidKey(): string {
  return (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ?? "";
}

function decodeKey(value: string): Uint8Array {
  const padded = (value + "=".repeat((4 - (value.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = window.atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function encodeKey(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let raw = "";
  for (let i = 0; i < bytes.length; i += 1) raw += String.fromCharCode(bytes[i]);
  return window.btoa(raw);
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return navigator.serviceWorker.ready;
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export async function pushState(userId: string | null): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (!vapidKey()) return "unconfigured";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted" || !userId || !supabase) return "off";

  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return "off";
    const { data } = await supabase
      .from("push_subscriptions")
      .select("id")
      .eq("endpoint", sub.endpoint)
      .maybeSingle();
    return data ? "on" : "off";
  } catch {
    return "off";
  }
}

export async function enablePush(userId: string): Promise<PushState> {
  if (!pushSupported()) throw new Error("This browser can't show notifications.");
  if (!vapidKey()) throw new Error("Push is not set up yet.");
  if (!supabase) throw new Error("Sign in to turn on push.");

  const permission = await Notification.requestPermission();
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "off";

  const client = supabase;
  const reg = await registration();

  // Start a new subscription for this account. The old endpoint stays with the
  // account that made it, and this browser gets a new one.
  const old = await reg.pushManager.getSubscription();
  if (old) await old.unsubscribe();

  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(vapidKey()) as BufferSource,
  });

  const { error } = await client.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh: encodeKey(sub.getKey("p256dh")),
      auth: encodeKey(sub.getKey("auth")),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" }
  );
  if (error) throw new Error(error.message);

  return "on";
}

export async function disablePush(userId: string): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await sub.unsubscribe();
  if (supabase) await supabase.from("push_subscriptions").delete().eq("user_id", userId);
}
