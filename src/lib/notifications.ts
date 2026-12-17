import { useEffect, useState } from "react";
import { useStore } from "../store";
import { supabase } from "./supabase";

export type NotificationKind = "follow" | "comment" | "like" | "save";

/** One row from notifications_feed. */
export interface AppNotification {
  id: string;
  kind: NotificationKind;
  actorId: string;
  actorHandle: string;
  actorName: string;
  actorColor: string;
  actorAvatar: string | null;
  actorAvatarKind: "image" | "video" | "gif";
  postId: string | null;
  postPoster: string | null;
  postCaption: string | null;
  body: string;
  createdAt: string;
  read: boolean;
}

const COLUMNS = [
  "id",
  "kind",
  "actor_id",
  "body",
  "read_at",
  "created_at",
  "actor_handle",
  "actor_name",
  "actor_color",
  "actor_avatar",
  "actor_avatar_kind",
  "post_id",
  "post_poster",
  "post_caption",
].join(", ");

type Row = Record<string, unknown>;

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function toNotification(row: Row): AppNotification {
  const kind = str(row.kind, "like") as NotificationKind;
  const avatarKind = str(row.actor_avatar_kind, "image");
  return {
    id: str(row.id),
    kind: kind === "follow" || kind === "comment" || kind === "save" ? kind : "like",
    actorId: str(row.actor_id),
    actorHandle: str(row.actor_handle, "cook"),
    actorName: str(row.actor_name, "Cook"),
    actorColor: str(row.actor_color, "#ff7a1a"),
    actorAvatar: (row.actor_avatar as string | null) ?? null,
    actorAvatarKind:
      avatarKind === "video" || avatarKind === "gif" ? avatarKind : "image",
    postId: (row.post_id as string | null) ?? null,
    postPoster: (row.post_poster as string | null) ?? null,
    postCaption: (row.post_caption as string | null) ?? null,
    body: str(row.body),
    createdAt: str(row.created_at),
    read: Boolean(row.read_at),
  };
}

export async function fetchNotifications(
  limit = 50
): Promise<{ notifications: AppNotification[]; error?: string }> {
  if (!supabase) return { notifications: [], error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("notifications_feed")
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return { notifications: [], error: error.message };
  return { notifications: ((data ?? []) as unknown as Row[]).map(toNotification) };
}

async function unreadCount(): Promise<number> {
  if (!supabase) return 0;
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  return count ?? 0;
}

export async function markAllNotificationsRead(): Promise<{ error?: string }> {
  if (!supabase) return { error: "Supabase is not configured." };
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  return error ? { error: error.message } : {};
}

/**
 * Live notification list for the signed-in user. The channel keeps the badge
 * current without a reload; signed out it stays empty.
 */
export function useNotifications() {
  const { authConfigured, signedIn, userId } = useStore();
  const live = authConfigured && signedIn && Boolean(userId);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    if (!live) {
      setNotifications([]);
      setUnread(0);
      return;
    }
    setLoading(true);
    const [list, count] = await Promise.all([fetchNotifications(), unreadCount()]);
    setNotifications(list.notifications);
    setUnread(count);
    setLoading(false);
  };

  useEffect(() => {
    const client = supabase;
    if (!live || !userId || !client) {
      setNotifications([]);
      setUnread(0);
      return;
    }

    let active = true;
    const load = async () => {
      const [list, count] = await Promise.all([fetchNotifications(), unreadCount()]);
      if (!active) return;
      setNotifications(list.notifications);
      setUnread(count);
    };

    void load();

    // Supabase reuses a channel by name. The app renders this hook twice, so
    // each mount gets its own name, or the second .on() throws.
    let channel: ReturnType<typeof client.channel> | null = null;
    try {
      channel = client
        .channel(`notifications-${userId}-${Math.random().toString(36).slice(2, 8)}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          () => void load()
        )
        .subscribe();
    } catch {
      // Realtime is a bonus. The list still loads and refreshes on open.
    }

    return () => {
      active = false;
      if (channel) void client.removeChannel(channel);
    };
  }, [live, userId]);

  const markAllRead = async () => {
    if (!live || unread === 0) return;
    const result = await markAllNotificationsRead();
    if (result.error) return;
    setNotifications((rows) => rows.map((row) => ({ ...row, read: true })));
    setUnread(0);
  };

  return { live, loading, notifications, unread, refresh, markAllRead };
}
