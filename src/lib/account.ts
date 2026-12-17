import { supabase } from "./supabase";

/** The migration every call here needs. */
const MIGRATION = "Run the 0006_followups migration, then try again.";

/** Missing table, column or function means the SQL was not run yet. */
function setupMessage(message: string): string {
  if (/does not exist|schema cache|could not find|function .*does not exist/i.test(message)) {
    return MIGRATION;
  }
  return message;
}

/** Deletes the signed in user. The database cascades to the profile and posts. */
export async function deleteMyAccount(): Promise<{ error?: string }> {
  if (!supabase) return { error: "No account to delete here." };

  const { error } = await supabase.rpc("delete_my_account");
  if (!error) return {};

  // delete_my_account ships in 0003, not 0006.
  if (/does not exist|schema cache|could not find/i.test(error.message)) {
    return { error: "Run the 0003_settings migration, then try again." };
  }
  return { error: error.message };
}

/** The whole account as one JSON file: profile, posts, comments, likes, saves. */
export async function exportMyData(): Promise<{ blob: Blob | null; error?: string }> {
  if (!supabase) return { blob: null, error: "Export needs a connected project." };

  const { data, error } = await supabase.rpc("export_my_data");
  if (error) return { blob: null, error: setupMessage(error.message) };

  const text = JSON.stringify(data ?? {}, null, 2);
  return { blob: new Blob([text], { type: "application/json" }) };
}

export function exportFileName(): string {
  return `table-export-${new Date().toISOString().slice(0, 10)}.json`;
}

/** Stores the birth year and stamps the check. Rejects anyone under 13. */
export async function recordAgeCheck(year: number): Promise<{ error?: string }> {
  if (!supabase) return {};

  const { error } = await supabase.rpc("record_age_check", { p_year: year });
  if (!error) return {};

  if (/under 13/i.test(error.message)) {
    return { error: "You must be 13 or older to use TABLE." };
  }
  if (/invalid year/i.test(error.message)) {
    return { error: "Enter a valid birth year." };
  }
  return { error: setupMessage(error.message) };
}

export interface NotifyPrefs {
  prefs: Record<string, boolean>;
  quietFrom: number | null;
  quietTo: number | null;
}

/**
 * The switches live on the device, but the push sender runs on the server and
 * cannot read them. Copy the same choices to the profile, under the keys the
 * sender checks: follow, comment, like, save and push.
 */
export async function saveNotifyPrefs(
  prefs: Record<string, boolean>,
  quietFrom: number | null,
  quietTo: number | null
): Promise<{ error?: string }> {
  if (!supabase) return {};

  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (!userId) return {};

  const stored = {
    ...prefs,
    follow: prefs.followers !== false,
    comment: prefs.replies !== false,
    like: prefs.likes !== false,
    save: prefs.likes !== false,
    push: prefs.push !== false,
  };

  const { error } = await supabase
    .from("profiles")
    .update({
      notification_prefs: stored,
      quiet_from: quietFrom,
      quiet_to: quietTo,
    })
    .eq("id", userId);

  return error ? { error: setupMessage(error.message) } : {};
}

export async function loadNotifyPrefs(userId: string): Promise<
  NotifyPrefs & { ageChecked: boolean; error?: string }
> {
  const empty = { prefs: {}, quietFrom: null, quietTo: null, ageChecked: false };
  if (!supabase || !userId) return { ...empty, ageChecked: true };

  const { data, error } = await supabase
    .from("profiles")
    .select("notification_prefs, quiet_from, quiet_to, age_checked_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) return { ...empty, error: setupMessage(error.message) };
  if (!data) return { ...empty, ageChecked: true };

  const row = data as {
    notification_prefs?: Record<string, unknown> | null;
    quiet_from?: number | null;
    quiet_to?: number | null;
    age_checked_at?: string | null;
  };

  const prefs: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(row.notification_prefs ?? {})) {
    if (typeof value === "boolean") prefs[key] = value;
  }

  return {
    prefs,
    quietFrom: typeof row.quiet_from === "number" ? row.quiet_from : null,
    quietTo: typeof row.quiet_to === "number" ? row.quiet_to : null,
    ageChecked: Boolean(row.age_checked_at),
  };
}
