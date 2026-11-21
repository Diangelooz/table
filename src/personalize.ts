import { creators, recipes, videos } from "./data";
import type { Video } from "./types";

/**
 * Turns on-platform behaviour (likes, saves, recipe saves, follows) into taste
 * signals, and turns those signals into a ranked feed. This is deliberately
 * transparent: the prototype should show its work, not pretend to have a model.
 */

export interface TasteWeight {
  name: string;
  score: number;
}

export interface Taste {
  cuisines: TasteWeight[];
  creators: TasteWeight[];
  kinds: TasteWeight[];
  likedCount: number;
  savedCount: number;
  recipeCount: number;
  followingCount: number;
  totalSignals: number;
  topCuisine?: string;
}

type Flags = Record<string, boolean>;

function bump(map: Map<string, number>, key: string, amount: number) {
  if (!key) return;
  map.set(key, (map.get(key) ?? 0) + amount);
}

function toWeights(map: Map<string, number>): TasteWeight[] {
  return [...map.entries()]
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name, score]) => ({ name, score }));
}

export function buildTaste(
  liked: Flags,
  savedVideos: Flags,
  recipeBox: Flags,
  following: Flags
): Taste {
  const cuisine = new Map<string, number>();
  const creator = new Map<string, number>();
  const kind = new Map<string, number>();

  for (const video of videos) {
    const isLiked = Boolean(liked[video.id]);
    const isSaved = Boolean(savedVideos[video.id]);
    if (isLiked) {
      bump(cuisine, video.cuisine, 2);
      bump(creator, video.creatorId, 2);
      bump(kind, video.kind, 1);
    }
    if (isSaved) {
      bump(cuisine, video.cuisine, 3);
      bump(creator, video.creatorId, 3);
      bump(kind, video.kind, 2);
    }
  }

  for (const recipe of recipes) {
    if (recipeBox[recipe.id]) bump(cuisine, recipe.cuisine, 3);
  }

  for (const person of creators) {
    if (!following[person.id]) continue;
    bump(creator, person.id, 2);
    for (const video of videos.filter((v) => v.creatorId === person.id)) {
      bump(cuisine, video.cuisine, 1);
    }
  }

  const cuisines = toWeights(cuisine);
  const creatorsRanked = toWeights(creator);
  const kinds = toWeights(kind);
  const likedCount = Object.values(liked).filter(Boolean).length;
  const savedCount = Object.values(savedVideos).filter(Boolean).length;
  const recipeCount = Object.values(recipeBox).filter(Boolean).length;
  const followingCount = Object.values(following).filter(Boolean).length;

  return {
    cuisines,
    creators: creatorsRanked,
    kinds,
    likedCount,
    savedCount,
    recipeCount,
    followingCount,
    totalSignals: likedCount + savedCount + recipeCount + followingCount,
    topCuisine: cuisines[0]?.name,
  };
}

export interface RankedVideo {
  video: Video;
  score: number;
}

export function rankVideos(pool: Video[], taste: Taste, following: Flags): RankedVideo[] {
  const cuisineScore = new Map(taste.cuisines.map((c) => [c.name, c.score]));
  const creatorScore = new Map(taste.creators.map((c) => [c.name, c.score]));
  const kindScore = new Map(taste.kinds.map((k) => [k.name, k.score]));

  return pool
    .map((video, index) => {
      const isFollowed = Boolean(following[video.creatorId]);
      const cuisine = cuisineScore.get(video.cuisine) ?? 0;
      const creator = creatorScore.get(video.creatorId) ?? 0;
      const kind = kindScore.get(video.kind) ?? 0;

      const score =
        100 -
        index * 1.5 +
        (isFollowed ? 55 : 0) +
        cuisine * 4 +
        creator * 2.5 +
        kind * 2;

      return { video, score };
    })
    .sort((a, b) => b.score - a.score);
}

export function tasteSummary(taste: Taste): string {
  if (taste.totalSignals === 0) return "Tune your For You";
  const parts = taste.cuisines.slice(0, 2).map((c) => c.name);
  if (parts.length === 0) {
    return taste.followingCount > 0 ? "Following-first feed" : "Tune your For You";
  }
  return `Tuned: ${parts.join(" · ")}`;
}
