// Sends a web push for each new row in public.notifications.
//
// Deploy:
//   1. Run 0005_notifications.sql and 0006_followups.sql in the SQL editor.
//   2. npx supabase functions deploy send-push
//   3. Set the secrets:
//        npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... \
//          VAPID_SUBJECT=mailto:you@example.com PUSH_WEBHOOK_SECRET=...
//      Make the keys with: npx web-push generate-vapid-keys
//   4. Dashboard, Integrations, Webhooks, new webhook:
//        table public.notifications, event INSERT,
//        type HTTP request, URL https://<project-ref>.supabase.co/functions/v1/send-push,
//        header Authorization: Bearer <PUSH_WEBHOOK_SECRET>
//
// The client reads VAPID_PUBLIC_KEY through VITE_VAPID_PUBLIC_KEY.
//
// A push is skipped, not failed, when the recipient turned that kind off, turned
// push off, or is inside their quiet hours. Likes on the same post within
// 20 minutes arrive as one push: "Ana and 3 others liked your post".

import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
};

const BUNDLE_WINDOW_MS = 20 * 60 * 1000;

type Kind = "follow" | "comment" | "like" | "save";

interface NotificationRecord {
  id?: string;
  user_id: string;
  actor_id: string;
  kind: Kind;
  body?: string;
  post_id?: string | null;
  actor_count?: number;
}

interface WebhookBody {
  record?: NotificationRecord;
}

interface Prefs {
  follow?: boolean;
  comment?: boolean;
  like?: boolean;
  save?: boolean;
  push?: boolean;
}

interface Recipient {
  notification_prefs: Prefs | string | null;
  quiet_from: number | null;
  quiet_to: number | null;
}

interface GroupRow {
  id: string;
  actor_id: string;
  actor_count: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The post page when there is a real post, the inbox otherwise. */
function target(postId: string | null | undefined): string {
  return postId && UUID.test(postId) ? `/#/post/${postId}` : "/#/inbox";
}

function plural(count: number): string {
  return count === 1 ? "1 other" : `${count} others`;
}

function text(
  kind: string,
  actor: string,
  body: string,
  others: number
): { title: string; body: string } {
  switch (kind) {
    case "follow":
      return { title: "New follower", body: `${actor} followed you.` };
    case "comment":
      return {
        title: "New comment",
        body: body ? `${actor}: ${body}` : `${actor} commented on your post.`,
      };
    case "like":
      return {
        title: "New like",
        body:
          others > 0
            ? `${actor} and ${plural(others)} liked your post.`
            : `${actor} liked your post.`,
      };
    case "save":
      return { title: "New save", body: `${actor} saved your post.` };
    default:
      return { title: "TABLE", body: "You have new activity." };
  }
}

function readPrefs(value: Prefs | string | null): Prefs {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as Prefs;
    } catch {
      return {};
    }
  }
  return value;
}

/** True when the current UTC hour falls in the quiet range, wrapping midnight. */
function quietNow(from: number | null, to: number | null, hour: number): boolean {
  if (from === null || to === null) return false;
  if (from === to) return false;
  if (from < to) return hour >= from && hour < to;
  return hour >= from || hour < to;
}

function skip(reason: string): Response {
  return new Response(JSON.stringify({ sent: 0, removed: 0, skipped: reason }), {
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const secret = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
  if (!secret || request.headers.get("Authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401, headers: cors });
  }

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  const subject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:hello@table.app";
  if (!publicKey || !privateKey) {
    return new Response("VAPID keys are not set", { status: 500, headers: cors });
  }
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
  } catch {
    // A key with the wrong shape would otherwise fail every single push.
    return new Response("VAPID keys are invalid", { status: 500, headers: cors });
  }

  let record: NotificationRecord | undefined;
  try {
    record = ((await request.json()) as WebhookBody).record;
  } catch {
    return new Response("Bad JSON", { status: 400, headers: cors });
  }
  if (!record?.user_id || !record.actor_id || !record.kind) {
    return new Response("No notification record", { status: 400, headers: cors });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );

  // ------------------------------------------------------------ preferences

  const { data: recipient, error: prefError } = await supabase
    .from("profiles")
    .select("notification_prefs, quiet_from, quiet_to")
    .eq("id", record.user_id)
    .maybeSingle<Recipient>();

  if (prefError) return new Response(prefError.message, { status: 500, headers: cors });

  if (recipient) {
    const prefs = readPrefs(recipient.notification_prefs);
    if (prefs.push === false) return skip("push off");
    if (prefs[record.kind] === false) return skip(`${record.kind} off`);
    if (quietNow(recipient.quiet_from, recipient.quiet_to, new Date().getUTCHours())) {
      return skip("quiet hours");
    }
  }

  // --------------------------------------------------------------- bundling
  // A like on a post that already had an unread like in the last 20 minutes
  // joins that row, so one person gets one push instead of ten.

  let actorId = record.actor_id;
  let others = Math.max(0, (record.actor_count ?? 1) - 1);

  const postId = record.post_id ?? null;
  if (record.kind === "like" && postId && record.id) {
    const cutoff = new Date(Date.now() - BUNDLE_WINDOW_MS).toISOString();
    const { data: group } = await supabase
      .from("notifications")
      .select("id, actor_id, actor_count")
      .eq("user_id", record.user_id)
      .eq("kind", "like")
      .eq("post_id", postId)
      .is("read_at", null)
      .neq("id", record.id)
      .gte("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle<GroupRow>();

    if (group) {
      const count = (group.actor_count ?? 1) + 1;
      const { error: bumpError } = await supabase
        .from("notifications")
        .update({ actor_count: count, updated_at: new Date().toISOString() })
        .eq("id", group.id);

      if (!bumpError) {
        actorId = group.actor_id;
        others = count - 1;
      }
    }
  }

  // -------------------------------------------------------------- delivery

  const [{ data: actor }, { data: subs, error }] = await Promise.all([
    supabase
      .from("profiles_public")
      .select("handle, display_name")
      .eq("id", actorId)
      .maybeSingle(),
    supabase
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", record.user_id),
  ]);

  if (error) return new Response(error.message, { status: 500, headers: cors });
  if (!subs || subs.length === 0) {
    return new Response(JSON.stringify({ sent: 0, removed: 0, skipped: "no subscriptions" }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const profile = actor as { handle?: string; display_name?: string } | null;
  const actorName = profile?.display_name || profile?.handle || "Someone";
  const url = target(postId);
  const message = text(record.kind, actorName, record.body ?? "", others);

  const payload = JSON.stringify({
    id: record.id ?? null,
    kind: record.kind,
    actor: profile?.handle ?? null,
    postId,
    title: message.title,
    body: message.body,
    url,
    tag: record.post_id ? `table-${record.kind}-${record.post_id}` : `table-${record.kind}`,
  });

  let sent = 0;
  let removed = 0;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        );
        sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", sub.id);
          removed += 1;
        }
      }
    })
  );

  return new Response(JSON.stringify({ sent, removed }), {
    headers: { ...cors, "Content-Type": "application/json" },
  });
});
