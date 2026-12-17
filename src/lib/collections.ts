import { supabase } from "./supabase";

/** Private named lists of posts, like "Weeknight dinners". */

export interface Collection {
  id: string;
  name: string;
  createdAt: string;
}

const NO_CLIENT = "Supabase is not configured.";

/** Names the migration when the tables are missing, and softens the twin name. */
function collectionsError(message: string): string {
  if (
    /does not exist|schema cache|Could not find the table|column .* does not exist|Could not find the .*column/i.test(
      message
    )
  ) {
    return "Run the 0007_collections migration, then reload.";
  }
  if (/duplicate key|unique constraint/i.test(message)) {
    return "You already have a collection with that name.";
  }
  return message;
}

export async function listCollections(
  userId: string
): Promise<{ collections: Collection[]; error?: string }> {
  if (!supabase) return { collections: [], error: NO_CLIENT };

  const { data, error } = await supabase
    .from("collections")
    .select("id, name, created_at")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true });

  if (error) return { collections: [], error: collectionsError(error.message) };

  return {
    collections: ((data ?? []) as { id: string; name: string; created_at: string }[]).map(
      (row) => ({ id: row.id, name: row.name, createdAt: row.created_at })
    ),
  };
}

export async function createCollection(
  userId: string,
  name: string
): Promise<{ collection?: Collection; error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const clean = name.trim();
  if (clean.length < 1) return { error: "Give the collection a name." };
  if (clean.length > 40) return { error: "Keep the name under 40 letters." };

  const { data, error } = await supabase
    .from("collections")
    .insert({ owner_id: userId, name: clean })
    .select("id, name, created_at")
    .single();

  if (error) return { error: collectionsError(error.message) };

  const row = data as { id: string; name: string; created_at: string };
  return { collection: { id: row.id, name: row.name, createdAt: row.created_at } };
}

/** The ids of this account's collections that already hold the post. */
export async function listPostCollectionIds(
  userId: string,
  postId: string
): Promise<{ ids: string[]; error?: string }> {
  if (!supabase) return { ids: [], error: NO_CLIENT };

  const { data, error } = await supabase
    .from("collections")
    .select("id")
    .eq("owner_id", userId);

  if (error) return { ids: [], error: collectionsError(error.message) };

  const ids = ((data ?? []) as { id: string }[]).map((row) => row.id);
  if (ids.length === 0) return { ids: [] };

  const { data: rows, error: rowsError } = await supabase
    .from("collection_posts")
    .select("collection_id")
    .in("collection_id", ids)
    .eq("post_id", postId);

  if (rowsError) return { ids: [], error: collectionsError(rowsError.message) };

  return {
    ids: ((rows ?? []) as { collection_id: string }[]).map((row) => row.collection_id),
  };
}

export async function addPostToCollection(
  collectionId: string,
  postId: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const { error } = await supabase
    .from("collection_posts")
    .insert({ collection_id: collectionId, post_id: postId });

  if (error && error.code !== "23505") return { error: collectionsError(error.message) };
  return {};
}

export async function removePostFromCollection(
  collectionId: string,
  postId: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const { error } = await supabase
    .from("collection_posts")
    .delete()
    .eq("collection_id", collectionId)
    .eq("post_id", postId);

  return error ? { error: collectionsError(error.message) } : {};
}
