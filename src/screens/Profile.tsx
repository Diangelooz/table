import { useEffect, useState } from "react";
import {
  currentUserId,
  creatorById,
  hasRegisteredCreator,
  videos,
  recipes,
  spots,
  products,
} from "../data";
import { fetchPostsByAuthor, relativeTime, type FeedPost } from "../lib/content";
import { shareProfile } from "../lib/links";
import { isPostId } from "../lib/safety";
import { useSafetyToggle } from "../lib/useSafety";
import { goBack, navigate } from "../router";
import { useStore } from "../store";
import type { Ingredient } from "../types";
import { Avatar, EmptyState, Icon, Logo, ScreenHeader, Sheet, Stars, Verified, type IconName } from "../ui";
import { formatCount, priceLabel } from "../utils";
import { distanceLabel, ingredientLine, shownAmount } from "../units";
import { LocationSheet } from "../sheets";

const ownPosters = [
  { poster: "/media/birria.jpg", views: 128400, label: "Birria test #3" },
  { poster: "/media/tlayuda.jpg", views: 86400, label: "Comal night" },
  { poster: "/media/noodles.jpg", views: 54300, label: "Chili oil, attempt 2" },
  { poster: "/media/ube.jpg", views: 41200, label: "Ube pancakes" },
  { poster: "/media/knife.jpg", views: 22800, label: "Claw grip practice" },
  { poster: "/media/soulfood.jpg", views: 18700, label: "Sunday plate" },
];

type Tab = "videos" | "private" | "reposts" | "favorites" | "likes";
type FavCat = "posts" | "playlists" | "recipes" | "spots" | "shop";

const aisleOrder: Ingredient["aisle"][] = ["Produce", "Meat & seafood", "Dairy & eggs", "Bakery", "Pantry", "Frozen"];

const tabs: { key: Tab; icon: IconName; label: string }[] = [
  { key: "videos", icon: "video", label: "Videos" },
  { key: "private", icon: "lock", label: "Private" },
  { key: "reposts", icon: "repost", label: "Reposts" },
  { key: "favorites", icon: "bookmark", label: "Favorites" },
  { key: "likes", icon: "heart", label: "Likes" },
];

export default function Profile() {
  const store = useStore();
  const { profile } = store;
  const [tab, setTab] = useState<Tab>("videos");
  const [locOpen, setLocOpen] = useState(false);
  const [favCat, setFavCat] = useState<FavCat>("posts");
  const [groceryOpen, setGroceryOpen] = useState(false);
  // No seeded wishlist: Shop starts empty for every account.
  const [shopSaved, setShopSaved] = useState<string[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(false);

  const live = store.authConfigured && store.signedIn && Boolean(store.userId);
  const [livePosts, setLivePosts] = useState<FeedPost[] | null>(null);

  // Signed in for real: the grid is the posts table, not the prototype's tiles.
  useEffect(() => {
    if (!live || !store.userId) {
      setLivePosts(null);
      return;
    }
    let active = true;
    void fetchPostsByAuthor(store.userId).then(({ posts }) => {
      if (active) setLivePosts(posts);
    });
    return () => {
      active = false;
    };
  }, [live, store.userId]);

  const user = creatorById(currentUserId);
  // Real counts: follows are hydrated from the follows table on sign-in.
  const followingCount = Object.values(store.following).filter(Boolean).length;
  const likedList = videos.filter((v) => store.liked[v.id]);
  const savedList = videos.filter((v) => store.savedVideos[v.id]);
  const box = recipes.filter((r) => store.recipeBox[r.id]);
  const savedSpotsList = spots.filter((s) => store.savedSpots[s.id]);
  const savedProducts = products.filter((p) => shopSaved.includes(p.id));
  const groceryGroups = aisleOrder
    .map((aisle) => ({
      aisle,
      items: box.flatMap((r) =>
        r.ingredients.map((ing, idx) => ({ ing, idx, recipe: r })).filter(({ ing }) => ing.aisle === aisle)
      ),
    }))
    .filter((g) => g.items.length > 0);
  const groceryTotal = groceryGroups.reduce((n, g) => n + g.items.length, 0);

  const copyProfileLink = () => {
    if (!store.userId) {
      store.toast("Sign in to share your profile");
      return;
    }
    void shareProfile(store.userId, profile.displayName).then((result) => {
      if (result === "copied") store.toast("Profile link copied");
      if (result === "failed") store.toast("Could not copy the link");
    });
  };

  // Playlists are not implemented yet, so nothing is pre-filled.
  const playlists: { id: string; name: string; count: number; poster: string; target: FavCat }[] = [];

  const favCats: { key: FavCat; label: string; count: number }[] = [
    { key: "posts", label: "Posts", count: savedList.length },
    { key: "playlists", label: "Playlists", count: playlists.length },
    { key: "recipes", label: "Recipes", count: box.length },
    { key: "spots", label: "Spots", count: savedSpotsList.length },
    { key: "shop", label: "Shop", count: savedProducts.length },
  ];

  const bannerStyle = profile.bannerImage
    ? undefined
    : { background: `linear-gradient(155deg, ${profile.bannerColor}, #131317 78%)` };

  if (draftsOpen) {
    return (
      <div className="screen profile-screen">
        <ScreenHeader title={`Drafts (${store.drafts.length})`} onBack={() => setDraftsOpen(false)} />
        <div className="profile-body">
          {store.drafts.length === 0 ? (
            <EmptyState
              icon="lock"
              title="No drafts"
              body="Save a post as a draft while you're creating it and it waits here until you post or delete it."
              action={
                <button className="btn btn-primary" onClick={() => navigate("create")}>
                  Start a post
                </button>
              }
            />
          ) : (
            <div className="draft-list">
              {store.drafts.map((d) => (
                <div className="draft-row" key={d.id}>
                  <img
                    src={d.poster}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.src = "/media/noodles.jpg";
                    }}
                  />
                  <div className="draft-body">
                    <strong>{d.caption || "Untitled draft"}</strong>
                    <span className="muted small">
                      {d.cuisine} · saved {relativeTime(new Date(d.createdAt).toISOString())}
                    </span>
                  </div>
                  <button className="draft-delete" onClick={() => store.deleteDraft(d.id)}>
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="screen profile-screen">
      <div className="profile-cover">
        <div className="cover-art" style={bannerStyle}>
          {profile.bannerImage && <img src={profile.bannerImage} alt="" className="banner-img" />}
        </div>
        <div className="profile-cover-actions">
          <span className="cover-logo-chip">
            <Logo size={30} />
          </span>
          <div className="cover-actions-right">
            <button className="icon-btn ghost-light" onClick={() => navigate("settings")} aria-label="Settings">
              <Icon name="settings" size={20} />
            </button>
          </div>
        </div>
      </div>

      <div className="profile-head">
        <div className="profile-avatar">
          <Avatar
            name={profile.displayName}
            color={user.color}
            size={82}
            ring
            src={profile.avatarPoster}
            kind={profile.avatarKind}
          />
          {profile.avatarKind !== "image" && (
            <span className="avatar-kind">{profile.avatarKind === "gif" ? "GIF" : "VIDEO"}</span>
          )}
        </div>
        <div className="profile-id">
          <h1>
            {profile.displayName} <Verified />
          </h1>
          <span className="handle">
            @{profile.username}
            {profile.pronouns && <span className="pronouns"> · {profile.pronouns}</span>}
          </span>
          <p>{profile.bio}</p>
          <div className="profile-meta-row">
            {profile.links.slice(0, 1).map((link) => (
              <span key={link.id} className="profile-link">
                <Icon name="arrow" size={11} /> {link.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="profile-stats">
        <div>
          <strong>{followingCount}</strong>
          <span>following</span>
        </div>
        <div>
          <strong>{formatCount(profile.followers)}</strong>
          <span>followers</span>
        </div>
        <div>
          <strong>{live ? "0" : "84.3K"}</strong>
          <span>likes</span>
        </div>
      </div>

      <div className="profile-actions">
        <button className="btn btn-primary btn-sm" onClick={() => navigate("edit-profile")}>
          Edit profile
        </button>
        <button className="btn btn-ghost btn-sm" onClick={copyProfileLink}>
          <Icon name="share" size={15} /> Share profile
        </button>
      </div>

      <div className="profile-tabs centered" role="tablist" aria-label="Profile sections">
        {tabs.filter((t) => t.key !== "likes" || profile.likesPublic).map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            aria-label={t.label}
            title={t.label}
            className={tab === t.key ? "active" : ""}
            onClick={() => setTab(t.key)}
          >
            <Icon
              name={t.icon}
              size={21}
              filled={tab === t.key && (t.key === "videos" || t.key === "favorites" || t.key === "likes")}
            />
          </button>
        ))}
      </div>

      <div className="profile-body">
        {tab === "videos" && (
          <>
            <div className="post-grid">
              {store.drafts.length > 0 && (
                <button className="post-tile drafts-tile" onClick={() => setDraftsOpen(true)}>
                  <Icon name="lock" size={18} />
                  <span>Drafts · {store.drafts.length}</span>
                </button>
              )}
              {live
                ? (livePosts ?? []).map((p) => (
                    <button key={p.id} className="post-tile" onClick={() => navigate("feed")}>
                      <img src={p.posterUrl ?? "/media/noodles.jpg"} alt="" />
                      <span>
                        <Icon name="play" size={11} filled /> {relativeTime(p.createdAt)}
                      </span>
                    </button>
                  ))
                : (
                  <>
                    {store.myPosts.map((p) => (
                      <button key={p.id} className="post-tile" onClick={() => navigate("feed")}>
                        <img src={p.poster} alt="" />
                        <span>
                          <Icon name="play" size={11} filled /> New
                        </span>
                      </button>
                    ))}
                    {ownPosters.map((p) => (
                      <button key={p.poster + p.label} className="post-tile" onClick={() => navigate("feed")}>
                        <img src={p.poster} alt="" />
                        <span>
                          <Icon name="play" size={11} filled /> {formatCount(p.views)}
                        </span>
                      </button>
                    ))}
                  </>
                )}
            </div>
            {live && livePosts !== null && livePosts.length === 0 && (
              <p className="muted small pad">No videos yet.</p>
            )}
          </>
        )}

        {tab === "private" && (
          <>
            <div className="privacy-note">
              <Icon name="lock" size={14} />
              <span>Private videos are visible only to you. Nobody is notified when you post one.</span>
            </div>
            <EmptyState
              icon="lock"
              title="Nothing private yet"
              body="Keep a video to yourself and it lives here. Drafts you save are in the Drafts tile on Videos."
            />
          </>
        )}

        {tab === "reposts" && (
          <>
            <div className="privacy-note">
              <Icon name="send" size={14} />
              <span>Reposts are public and appear on your profile with the original creator credited.</span>
            </div>
            <EmptyState
              icon="repost"
              title="No reposts yet"
              body="Anything you re-share lands here, with the original creator credited."
              action={
                <button className="btn btn-primary" onClick={() => navigate("feed")}>
                  Browse videos
                </button>
              }
            />
          </>
        )}

        {tab === "favorites" && (
          <>
            <div className="fav-rail" role="tablist" aria-label="Saved">
              {favCats.map((c) => (
                <button
                  key={c.key}
                  role="tab"
                  aria-selected={favCat === c.key}
                  className={favCat === c.key ? "active" : ""}
                  onClick={() => setFavCat(c.key)}
                >
                  {c.label} <span>{c.count}</span>
                </button>
              ))}
            </div>

            {favCat === "posts" && (
              <div className="fav-body">
                {savedList.length === 0 ? (
                  <EmptyState
                    icon="bookmark"
                    title="No saved posts yet"
                    body="Tap the bookmark on any video and it lands here."
                    action={
                      <button className="btn btn-primary" onClick={() => navigate("feed")}>
                        Back to For You
                      </button>
                    }
                  />
                ) : (
                  <div className="post-grid">
                    {savedList.map((v) => (
                      <button key={v.id} className="post-tile" onClick={() => navigate(`recipe/${v.id}`)}>
                        <img src={v.poster} alt="" />
                        <span>
                          <Icon name="bookmark" size={11} filled /> Saved
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {favCat === "playlists" && (
              <div className="fav-body">
                <EmptyState
                  icon="bookmark"
                  title="No playlists yet"
                  body="Group your saved videos into collections and they show up here."
                  action={
                    <button className="btn btn-primary" onClick={() => navigate("feed")}>
                      Find something to save
                    </button>
                  }
                />
              </div>
            )}

            {favCat === "recipes" && (
              <div className="fav-body">
                <button className="tool-card grocery-row" onClick={() => setGroceryOpen(true)}>
                  <span className="tool-icon">
                    <Icon name="cart" size={18} />
                  </span>
                  <span className="tool-body">
                    <strong>Grocery list</strong>
                    <span className="muted small">
                      {groceryTotal} ingredients from {box.length} recipes
                    </span>
                  </span>
                  <Icon name="chevron" size={16} />
                </button>
                {box.length === 0 ? (
                  <EmptyState
                    icon="book"
                    title="Your recipe box is empty"
                    body="None yet."
                    action={
                      <button className="btn btn-primary" onClick={() => navigate("section/recipes")}>
                        Browse recipes
                      </button>
                    }
                  />
                ) : (
                  <div className="recipe-grid">
                    {box.map((r) => {
                      const video = videos.find((v) => v.recipeId === r.id);
                      return (
                        <article className="recipe-tile" key={r.id}>
                          <button className="recipe-tile-media" onClick={() => navigate(`recipe/${video?.id ?? ""}`)}>
                            <img src={video?.poster ?? "/media/noodles.jpg"} alt="" />
                            <span className="recipe-tile-time">
                              <Icon name="clock" size={11} /> {r.prepMin + r.cookMin} min
                            </span>
                          </button>
                          <div className="recipe-tile-body">
                            <button onClick={() => navigate(`recipe/${video?.id ?? ""}`)}>
                              <strong>{r.title}</strong>
                              <span className="muted small">
                                {r.cuisine} · {r.servings} servings · {r.difficulty}
                              </span>
                            </button>
                            <div className="recipe-tile-actions">
                              <span className="muted small">{r.ingredients.length} ingredients</span>
                              <button
                                className="save-round on"
                                onClick={() => {
                                  store.toggleRecipe(r.id);
                                  store.toast("Removed from recipe box");
                                }}
                                aria-label="Remove recipe"
                              >
                                <Icon name="bookmark" size={16} filled />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {favCat === "spots" && (
              <div className="fav-body">
                {savedSpotsList.length === 0 ? (
                  <EmptyState
                    icon="pin"
                    title="No spots saved"
                    body="Save restaurants and food trucks from the map and they'll live on this list."
                    action={
                      <button className="btn btn-primary" onClick={() => navigate("spots")}>
                        Open the map
                      </button>
                    }
                  />
                ) : (
                  <>
                    <button className="btn btn-ghost btn-block" onClick={() => navigate("spots")}>
                      <Icon name="map" size={16} /> View all on map
                    </button>
                    {savedSpotsList.map((s) => (
                      <div className="spot-row" key={s.id}>
                        <button className="spot-row-main" onClick={() => navigate(`spot/${s.id}`)}>
                          <img src={s.photo} alt="" />
                          <span className="spot-row-body">
                            <span className="spot-row-top">
                              <strong>{s.name}</strong>
                              <span className={s.openNow ? "open" : "closed"}>{s.openNow ? "Open" : "Closed"}</span>
                            </span>
                            <span className="muted small">
                              {s.type} · {s.cuisine} · {priceLabel(s.price)}
                            </span>
                            <span className="spot-mini-row">
                              <Stars value={s.rating} count={s.reviews} />
                              <span className="muted small">
                                {distanceLabel(s.distanceKm, store.prefs.units.distance)}
                              </span>
                            </span>
                          </span>
                        </button>
                        <button
                          className="spot-save on"
                          aria-label="Remove from list"
                          onClick={() => {
                            store.toggleSpot(s.id);
                            store.toast("Removed from your list");
                          }}
                        >
                          <Icon name="bookmark" size={18} filled />
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {favCat === "shop" && (
              <div className="fav-body">
                {savedProducts.length === 0 ? (
                  <EmptyState
                    icon="cart"
                    title="No shop items saved"
                    body="Save gear and pantry staples from the shop and they'll wait here."
                    action={
                      <button className="btn btn-primary" onClick={() => navigate("section/shop")}>
                        Browse the shop
                      </button>
                    }
                  />
                ) : (
                  savedProducts.map((p) => (
                    <div className="shop-saved-row" key={p.id}>
                      <button className="shop-saved-main" onClick={() => navigate(`shop/${p.id}`)}>
                        <img src={p.image} alt="" />
                        <span className="saved-video-body">
                          <span className="muted small">{p.brand}</span>
                          <strong>{p.name}</strong>
                          <span className="muted small">
                            ${p.price} · {p.category}
                          </span>
                        </span>
                      </button>
                      <button
                        className="save-round on"
                        aria-label="Remove from saved"
                        onClick={() => setShopSaved((prev) => prev.filter((id) => id !== p.id))}
                      >
                        <Icon name="bookmark" size={16} filled />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}

        {tab === "likes" && (
          <>
            <div className="likes-toolbar">
              <div>
                <strong>{likedList.length} liked</strong>
                <span className="muted small">
                  {profile.likesPublic ? "Public" : "Private"}
                </span>
              </div>
              <button
                className={`btn btn-sm ${profile.likesPublic ? "btn-ghost" : "btn-primary"}`}
                onClick={() => {
                  const next = !profile.likesPublic;
                  store.updateProfile({ likesPublic: next });
                  void store.saveProfile({ likesPublic: next }).then((result) => {
                    if (result.error) {
                      store.updateProfile({ likesPublic: !next });
                      store.toast(result.error);
                      return;
                    }
                    store.toast(next ? "Likes are public" : "Likes are private again");
                  });
                }}
              >
                <Icon name={profile.likesPublic ? "lock" : "users"} size={14} />
                {profile.likesPublic ? "Make private" : "Make public"}
              </button>
            </div>

            {likedList.length === 0 ? (
              <EmptyState
                icon="heart"
                title="No liked videos yet"
                body="Double-tap a video in For You and it shows up here. Private by default."
                action={
                  <button className="btn btn-primary" onClick={() => navigate("feed")}>
                    Find something to like
                  </button>
                }
              />
            ) : (
              <div className="post-grid">
                {likedList.map((v) => (
                  <button key={v.id} className="post-tile" onClick={() => navigate(`recipe/${v.id}`)}>
                    <img src={v.poster} alt="" />
                    <span>
                      <Icon name="heart" size={11} filled /> Liked
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>


      <Sheet open={groceryOpen} onClose={() => setGroceryOpen(false)} title="Grocery list">
        <div className="grocery">
          <div className="grocery-head">
            <div>
              <strong>{groceryTotal} items</strong>
              <p className="muted small">From {box.length} saved recipes</p>
            </div>
          </div>
          {groceryGroups.length === 0 ? (
            <p className="muted small">No recipes yet.</p>
          ) : (
            groceryGroups.map((g) => (
              <div className="grocery-group" key={g.aisle}>
                <h4>
                  {g.aisle}
                  <span>{g.items.length}</span>
                </h4>
                {g.items.map(({ ing, idx, recipe }) => {
                  const key = `${recipe.id}:${idx}`;
                  const done = Boolean(store.checked[key]);
                  const amount = shownAmount(ing.qty, ing.unit, 1, store.prefs.units.recipes);
                  return (
                    <button
                      key={key}
                      className={`grocery-item${done ? " done" : ""}`}
                      onClick={() => store.toggleChecked(key)}
                    >
                      <span className="tick">{done && <Icon name="check" size={12} />}</span>
                      <span className="grocery-text">
                        {ing.qty !== null && <b>{amount.qty}</b>} {amount.unit} {ing.item}
                      </span>
                      <span className="grocery-recipe">{recipe.title.split(" ").slice(0, 2).join(" ")}</span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
          {groceryGroups.length > 0 && (
            <div className="grocery-actions">
              <button
                className="btn btn-primary"
                onClick={() => {
                  const text = groceryGroups
                    .map(
                      (g) =>
                        `${g.aisle}\n${g.items
                          .map(({ ing }) =>
                            `- ${ingredientLine(ing.qty, ing.unit, ing.item, 1, store.prefs.units.recipes)}`
                          )
                          .join("\n")}`
                    )
                    .join("\n\n");
                  navigator.clipboard?.writeText(text).catch(() => {});
                  store.toast("Grocery list copied");
                }}
              >
                <Icon name="arrow" size={16} /> Copy list
              </button>
            </div>
          )}
        </div>
      </Sheet>

      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  );
}

export function CreatorScreen({ id }: { id: string }) {
  const { following, toggleFollow, toast, blocked, muted, userId, authConfigured } = useStore();
  const creator = creatorById(id);
  // Seed ids like c-maya are demo people, so there is no row to write.
  const canSave = authConfigured && Boolean(userId) && isPostId(creator.id);
  // A registered id is a person who signed up, so their grid is their posts.
  const isReal = hasRegisteredCreator(id);
  const [realPosts, setRealPosts] = useState<FeedPost[] | null>(null);
  const theirVideos = isReal ? [] : videos.filter((v) => v.creatorId === creator.id);
  const isFollowing = Boolean(following[creator.id]);
  const isBlocked = Boolean(blocked[creator.id]);
  const isMuted = Boolean(muted[creator.id]);
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleSafety = useSafetyToggle(canSave);

  const changeBlock = () => toggleSafety("block", creator.id, creator.handle);
  const changeMute = () => toggleSafety("mute", creator.id, creator.handle);

  useEffect(() => {
    if (!isReal) {
      setRealPosts(null);
      return;
    }
    let active = true;
    void fetchPostsByAuthor(id).then(({ posts }) => {
      if (active) setRealPosts(posts);
    });
    return () => {
      active = false;
    };
  }, [id, isReal]);

  return (
    <div className="screen profile-screen">
      <div className="profile-cover creator-cover">
        <div className="cover-art" style={{ background: `linear-gradient(140deg, ${creator.color}, #131317)` }} />
        <div className="profile-cover-actions">
          <button className="icon-btn ghost-light" onClick={() => goBack("feed")} aria-label="Back">
            <Icon name="back" size={20} />
          </button>
          <button
            className="icon-btn ghost-light"
            onClick={() => {
              void shareProfile(creator.id, creator.name).then((result) => {
                if (result === "copied") toast("Profile link copied");
                if (result === "failed") toast("Could not copy the link");
              });
            }}
            aria-label="Share"
          >
            <Icon name="share" size={19} />
          </button>
        </div>
      </div>
      <div className="profile-head">
        <div className="profile-avatar">
          <Avatar name={creator.name} color={creator.color} size={82} ring />
        </div>
        <div className="profile-id">
          <h1>
            {creator.name} {creator.verified && <Verified />}
          </h1>
          <span className="handle">@{creator.handle}</span>
          <p>{creator.bio}</p>
          <span className="loc-line">
            <Icon name="pin" size={13} /> {creator.location}
          </span>
        </div>
      </div>
      <div className="profile-stats">
        <div>
          <strong>{formatCount(creator.followers)}</strong>
          <span>followers</span>
        </div>
        <div>
          <strong>{isReal ? realPosts?.length ?? 0 : theirVideos.length}</strong>
          <span>videos</span>
        </div>
        <div>
          <strong>{isReal ? 0 : formatCount(theirVideos.reduce((n, v) => n + v.saves, 0))}</strong>
          <span>saves</span>
        </div>
      </div>
      <div className="profile-actions">
        <button
          className={`btn btn-sm ${isFollowing ? "btn-ghost" : "btn-primary"}`}
          onClick={() => {
            toggleFollow(creator.id);
            toast(isFollowing ? `Unfollowed @${creator.handle}` : `Following @${creator.handle}, their videos move up`);
          }}
        >
          {isFollowing ? "Following" : "Follow"}
        </button>
        <div className="profile-menu-wrap">
          <button
            className="btn btn-ghost btn-sm profile-menu-btn"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="More actions"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <Icon name="chevron" size={16} />
          </button>
          {menuOpen && (
            <>
              <button
                className="profile-menu-backdrop"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
              />
              <div className="profile-menu" role="menu">
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    changeMute();
                  }}
                >
                  <Icon name="userBlocked" size={16} />
                  {isMuted ? `Unmute @${creator.handle}` : `Mute @${creator.handle}`}
                </button>
                <button
                  role="menuitem"
                  className="danger"
                  onClick={() => {
                    setMenuOpen(false);
                    changeBlock();
                  }}
                >
                  <Icon name="lock" size={16} />
                  {isBlocked ? "Unblock" : "Block"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="profile-tabs centered">
        <button className="active">Videos</button>
        <button onClick={() => toast("Recipe box is private on profiles")}>Favorites</button>
      </div>

      <div className="profile-body">
        <div className="post-grid">
          {isReal
            ? (realPosts ?? []).map((p) => (
                <button key={p.id} className="post-tile" onClick={() => navigate("feed")}>
                  <img src={p.posterUrl ?? "/media/noodles.jpg"} alt="" />
                  <span>
                    <Icon name="play" size={11} filled /> {relativeTime(p.createdAt)}
                  </span>
                </button>
              ))
            : theirVideos.map((v) => (
                <button key={v.id} className="post-tile" onClick={() => navigate(`recipe/${v.id}`)}>
                  <img src={v.poster} alt="" />
                  <span>
                    <Icon name="play" size={11} filled /> {formatCount(v.views)}
                  </span>
                </button>
              ))}
        </div>
        {!isReal && theirVideos.length === 0 && <p className="muted small pad">No videos yet.</p>}
        {isReal && realPosts !== null && realPosts.length === 0 && (
          <p className="muted small pad">No videos yet.</p>
        )}

        {!isReal && (
          <section className="card">
            <div className="card-head">
              <h3>Where they eat</h3>
            </div>
            <p className="muted small">
              {theirVideos.filter((v) => v.spotId).length} spots tagged.{" "}
              <button className="link-inline" onClick={() => navigate("spots")}>
                See on map
              </button>
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
