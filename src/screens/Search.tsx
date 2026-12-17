import { useEffect, useMemo, useRef, useState } from "react";
import { creatorById, creators, registerCreators, videos } from "../data";
import {
  creatorFromPost,
  searchCreators,
  searchPosts,
  type CreatorHit,
  type FeedPost,
} from "../lib/content";
import { goBack, navigate } from "../router";
import { SEARCH_HISTORY_KEY } from "../settings";
import { useStore } from "../store";
import { Avatar, Icon } from "../ui";
import type { Video } from "../types";

interface Suggestion {
  text: string;
  label?: string;
  kind: "recent" | "trending" | "sound";
}

const RECENT_BASE = "table.search.recent";
const MAX_RECENT = 8;
const hashtagPattern = /#[\p{L}\p{N}_]+/gu;

function hashtagsIn(text: string) {
  return text.match(hashtagPattern) ?? [];
}

function tagLabel(tag: string) {
  return tag.startsWith("#") ? tag : `#${tag}`;
}

function readRecent(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string").slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

function writeRecent(key: string, next: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(next.slice(0, MAX_RECENT)));
  } catch {
    /* storage can be unavailable; search still works */
  }
}

function NoResults() {
  return <p className="search-none">No results found</p>;
}

export default function Search() {
  const store = useStore();
  const live = store.authConfigured && store.signedIn;
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [people, setPeople] = useState<CreatorHit[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seed, setSeed] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  // Signed out keeps its own list. Signed in gets one list per account.
  const recentKey = store.userId ? `${RECENT_BASE}.${store.userId}` : SEARCH_HISTORY_KEY;

  useEffect(() => {
    input.current?.focus();
  }, []);

  useEffect(() => {
    setRecent(readRecent(recentKey));
  }, [recentKey]);

  // One debounce for both queries, so a fast typist sends one round.
  useEffect(() => {
    const value = query.trim();
    if (!value) {
      setTerm("");
      return;
    }
    const timer = window.setTimeout(() => setTerm(value), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!live || !term) {
      seq.current += 1;
      setPeople([]);
      setPosts([]);
      setBusy(false);
      setError(null);
      return;
    }

    const ticket = (seq.current += 1);
    let active = true;
    setBusy(true);
    setError(null);

    void Promise.all([searchCreators(term, 10), searchPosts(term, 20)]).then(
      ([creatorResult, postResult]) => {
        if (!active || ticket !== seq.current) return;
        setPeople(creatorResult.creators);
        setPosts(postResult.posts);
        setError(creatorResult.error ?? postResult.error ?? null);
        setBusy(false);
      }
    );

    return () => {
      active = false;
    };
  }, [term, live]);

  const q = query.trim().toLowerCase();
  const visiblePeople = people.filter((person) => !store.blocked[person.id]);
  const visiblePosts = posts.filter((post) => !store.blocked[post.authorId]);

  // Signed out still searches the seeded catalogue.
  const seeded = useMemo(() => {
    if (live || !q) {
      return { people: [] as CreatorHit[], videos: [] as Video[], tags: [] as string[], sounds: [] as string[] };
    }
    const bare = q.replace(/^[@#]/, "");

    const found: CreatorHit[] = creators
      .filter((c) => c.name.toLowerCase().includes(bare) || c.handle.toLowerCase().includes(bare))
      .slice(0, 8)
      .map((c) => ({ id: c.id, name: c.name, handle: c.handle, color: c.color, avatarUrl: null }));

    const videoHits = videos
      .filter((v) => {
        const creator = creatorById(v.creatorId);
        return (
          v.caption.toLowerCase().includes(bare) ||
          v.sound.toLowerCase().includes(bare) ||
          v.tags.some((t) => t.toLowerCase().includes(bare)) ||
          creator.name.toLowerCase().includes(bare) ||
          creator.handle.toLowerCase().includes(bare)
        );
      })
      .slice(0, 12);

    const tagSet = new Set<string>();
    for (const video of videos) {
      for (const tag of video.tags) tagSet.add(tagLabel(tag).toLowerCase());
      for (const tag of hashtagsIn(video.caption)) tagSet.add(tag.toLowerCase());
    }
    const tags = [...tagSet].filter((tag) => tag.includes(bare)).slice(0, 10);
    const sounds = [...new Set(videos.map((v) => v.sound))]
      .filter((sound) => sound.toLowerCase().includes(bare))
      .slice(0, 8);

    return { people: found, videos: videoHits, tags, sounds };
  }, [live, q]);

  const suggestions = useMemo<Suggestion[]>(() => {
    if (!live) {
      const recentRows: Suggestion[] = recent.map((text) => ({
        text,
        label: "Recent search",
        kind: "recent",
      }));
      const tagCounts = new Map<string, number>();
      for (const video of videos) {
        for (const tag of video.tags) {
          const label = tagLabel(tag).toLowerCase();
          tagCounts.set(label, (tagCounts.get(label) ?? 0) + 1);
        }
      }
      const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag);
      const cuisines = [...new Set(videos.map((v) => v.cuisine).filter(Boolean))];
      const pool: Suggestion[] = [
        ...topTags.slice(0, 4).map((tag) => ({ text: tag, label: "Trending", kind: "trending" as const })),
        ...cuisines.slice(0, 3).map((cuisine) => ({ text: `${cuisine} food`, label: "Trending", kind: "trending" as const })),
        ...creators.slice(0, 4).map((creator) => ({ text: `@${creator.handle}`, label: "Creator", kind: "trending" as const })),
      ];
      const rotated = pool.length ? [...pool.slice(seed % pool.length), ...pool.slice(0, seed % pool.length)] : [];
      return [...recentRows, ...rotated].slice(0, 10);
    }

    // Signed in: the last searches are the only suggestions that are real.
    return recent.map((text) => ({ text, label: "Recent search", kind: "recent" }));
  }, [live, recent, seed]);

  const remember = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    const next = [clean, ...readRecent(recentKey).filter((item) => item.toLowerCase() !== clean.toLowerCase())];
    writeRecent(recentKey, next);
    setRecent(readRecent(recentKey));
  };

  const submit = () => {
    const value = query.trim();
    if (!value) return;
    remember(value);
    input.current?.blur();
  };

  const openCreator = (person: CreatorHit) => {
    registerCreators([
      { id: person.id, name: person.name, handle: person.handle, bio: "", location: "", followers: 0, color: person.color },
    ]);
    remember(query);
    navigate(`creator/${person.id}`);
  };

  const openPost = (post: FeedPost) => {
    registerCreators([creatorFromPost(post)]);
    remember(query);
    navigate(`post/${post.id}`);
  };

  const openSeededVideo = (video: Video) => {
    remember(query);
    navigate(`recipe/${video.id}`);
  };

  const clearRecent = () => {
    writeRecent(recentKey, []);
    setRecent([]);
  };

  const recentBlock =
    recent.length > 0 ? (
      <div className="search-group">
        <h3>Recent searches</h3>
        {recent.map((text) => (
          <button key={text} className="search-suggest" onClick={() => setQuery(text)}>
            <span className="search-suggest-dot recent" />
            <span className="search-suggest-body">
              <strong>{text}</strong>
            </span>
          </button>
        ))}
        <button className="search-refresh" onClick={clearRecent}>
          Clear recent searches
        </button>
      </div>
    ) : null;

  const total = live
    ? visiblePeople.length + visiblePosts.length
    : seeded.people.length + seeded.videos.length + seeded.tags.length + seeded.sounds.length;

  return (
    <div className="screen search-screen">
      <form
        className="search-head"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <button className="icon-btn" type="button" onClick={() => goBack("feed")} aria-label="Back">
          <Icon name="back" size={20} />
        </button>
        <label className="search-bar">
          <Icon name="search" size={17} />
          <input
            ref={input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            enterKeyHint="search"
            placeholder="Search cooks, dishes, places"
            aria-label="Search TABLE"
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button
              className="search-clear"
              type="button"
              onClick={() => {
                setQuery("");
                input.current?.focus();
              }}
              aria-label="Clear search"
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
        {query.trim() ? (
          <button className="search-submit" type="submit">
            Search
          </button>
        ) : null}
      </form>

      <div className="search-body">
        {error && <p className="search-none">{error}</p>}

        {!q ? (
          live ? (
            <div className="search-landing">
              <div className="search-landing-head">
                <h2>Recent searches</h2>
              </div>
              {recent.length === 0 ? (
                <p className="search-none">Search for a cook, a dish or a place.</p>
              ) : (
                <>
                  {recent.map((text) => (
                    <button key={text} className="search-suggest" onClick={() => setQuery(text)}>
                      <span className="search-suggest-dot recent" />
                      <span className="search-suggest-body">
                        <strong>{text}</strong>
                      </span>
                    </button>
                  ))}
                  <button className="search-refresh" onClick={clearRecent}>
                    Clear recent searches
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="search-landing">
              <div className="search-landing-head">
                <h2>You may like</h2>
                <button className="search-refresh" onClick={() => setSeed((value) => value + 1)}>
                  <Icon name="repost" size={14} /> Refresh
                </button>
              </div>
              {suggestions.length === 0 ? (
                <p className="search-none">No suggestions yet.</p>
              ) : (
                suggestions.map((suggestion, index) => (
                  <button
                    key={`${suggestion.text}-${index}`}
                    className="search-suggest"
                    onClick={() => {
                      setQuery(suggestion.text);
                      input.current?.focus();
                    }}
                  >
                    <span className={`search-suggest-dot ${suggestion.kind}`} />
                    <span className="search-suggest-body">
                      <strong>{suggestion.text}</strong>
                      {suggestion.label && <span className="search-suggest-label">{suggestion.label}</span>}
                    </span>
                  </button>
                ))
              )}
            </div>
          )
        ) : total === 0 ? (
          <div className="search-empty">
            <Icon name="search" size={22} />
            <strong>{busy ? "Searching…" : `No results for “${query.trim()}”`}</strong>
            <p className="muted small">Try a cook, a dish or a place.</p>
          </div>
        ) : null}

        {live && q && total > 0 && (
          <>
            <div className="search-group">
              <h3>Cooks</h3>
              {visiblePeople.length === 0 ? (
                <NoResults />
              ) : (
                visiblePeople.map((person) => (
                  <button key={person.id} className="search-row" onClick={() => openCreator(person)}>
                    <Avatar name={person.name} color={person.color} size={40} src={person.avatarUrl ?? undefined} />
                    <span className="search-row-body">
                      <strong>{person.name}</strong>
                      <span className="muted small">@{person.handle}</span>
                    </span>
                    <Icon name="chevron" size={15} />
                  </button>
                ))
              )}
            </div>

            <div className="search-group">
              <h3>Posts</h3>
              {visiblePosts.length === 0 ? (
                <NoResults />
              ) : (
                visiblePosts.map((post) => (
                  <button key={post.id} className="search-row" onClick={() => openPost(post)}>
                    <img className="search-thumb" src={post.posterUrl ?? "/media/noodles.jpg"} alt="" />
                    <span className="search-row-body">
                      <strong>{post.caption}</strong>
                      <span className="muted small">
                        @{post.authorHandle}
                        {post.cuisine ? ` · ${post.cuisine}` : ""}
                        {post.locationLabel ? ` · ${post.locationLabel}` : ""}
                      </span>
                    </span>
                    <Icon name="chevron" size={15} />
                  </button>
                ))
              )}
            </div>
          </>
        )}

        {live && q && total === 0 && !busy && !error && recentBlock}

        {!live && q && total > 0 && (
          <>
            <div className="search-group">
              <h3>Accounts</h3>
              {seeded.people.length === 0 ? (
                <NoResults />
              ) : (
                seeded.people.map((person) => (
                  <button key={person.id} className="search-row" onClick={() => openCreator(person)}>
                    <Avatar name={person.name} color={person.color} size={40} />
                    <span className="search-row-body">
                      <strong>{person.name}</strong>
                      <span className="muted small">@{person.handle}</span>
                    </span>
                    <Icon name="chevron" size={15} />
                  </button>
                ))
              )}
            </div>

            <div className="search-group">
              <h3>Videos</h3>
              {seeded.videos.length === 0 ? (
                <NoResults />
              ) : (
                seeded.videos.map((video) => (
                  <button key={video.id} className="search-row" onClick={() => openSeededVideo(video)}>
                    <img className="search-thumb" src={video.poster} alt="" />
                    <span className="search-row-body">
                      <strong>{video.caption}</strong>
                      <span className="muted small">
                        @{creatorById(video.creatorId).handle} · {video.sound}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>

            {seeded.tags.length > 0 && (
              <div className="search-group">
                <h3>Hashtags</h3>
                <div className="search-chips">
                  {seeded.tags.map((tag) => (
                    <button key={tag} className="search-chip" onClick={() => setQuery(tag)}>
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {seeded.sounds.length > 0 && (
              <div className="search-group">
                <h3>Sounds</h3>
                {seeded.sounds.map((sound) => (
                  <button key={sound} className="search-row" onClick={() => setQuery(sound)}>
                    <span className="search-round">
                      <Icon name="music" size={16} />
                    </span>
                    <span className="search-row-body">
                      <strong>{sound}</strong>
                      <span className="muted small">
                        {videos.filter((v) => v.sound === sound).length} videos
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
