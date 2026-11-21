import { useEffect, useState } from "react";
import { currentUserId, creatorById, videos, videoById, recipes, spots, products } from "../data";
import { goBack, navigate } from "../router";
import { useStore } from "../store";
import type { Ingredient } from "../types";
import { Avatar, EmptyState, Icon, Logo, Sheet, Stars, Verified, type IconName } from "../ui";
import { formatCount, priceLabel, scaleQty } from "../utils";
import { LocationSheet } from "../sheets";

const ownPosters = [
  { poster: "/media/birria.jpg", views: 128400, label: "Birria test #3" },
  { poster: "/media/tlayuda.jpg", views: 86400, label: "Comal night" },
  { poster: "/media/noodles.jpg", views: 54300, label: "Chili oil, attempt 2" },
  { poster: "/media/ube.jpg", views: 41200, label: "Ube pancakes" },
  { poster: "/media/knife.jpg", views: 22800, label: "Claw grip practice" },
  { poster: "/media/soulfood.jpg", views: 18700, label: "Sunday plate" },
];

const privateVideos = [
  { poster: "/media/ube.jpg", label: "Ube pancakes, take 4", note: "Too much ube — saving for later" },
  { poster: "/media/noodles.jpg", label: "Noodle pull practice", note: "Draft" },
  { poster: "/media/smashburger.jpg", label: "Smash test", note: "Way too salty" },
];

const repostIds = ["v-tlayuda", "v-soul", "v-hack-knife"];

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

export default function Profile({ openSettings = false }: { openSettings?: boolean }) {
  const store = useStore();
  const { profile } = store;
  const [tab, setTab] = useState<Tab>("videos");
  const [settings, setSettings] = useState(openSettings);
  const [locOpen, setLocOpen] = useState(false);
  const [favCat, setFavCat] = useState<FavCat>("posts");
  const [groceryOpen, setGroceryOpen] = useState(false);
  const [shopSaved, setShopSaved] = useState<string[]>(["p-chili", "p-ube", "p-pan"]);

  useEffect(() => {
    if (openSettings) setSettings(true);
  }, [openSettings]);

  const user = creatorById(currentUserId);
  const followingCount = 84 + Object.values(store.following).filter(Boolean).length;
  const likedList = videos.filter((v) => store.liked[v.id]);
  const savedList = videos.filter((v) => store.savedVideos[v.id]);
  const reposts = repostIds.map(videoById).filter((v) => Boolean(v));
  const recipeCount = Object.values(store.recipeBox).filter(Boolean).length;
  const spotCount = Object.values(store.savedSpots).filter(Boolean).length;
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
    const url = `https://table.app/@${profile.username}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    store.toast("Profile link copied");
  };

  const playlists: { id: string; name: string; count: number; poster: string; target: FavCat }[] = [
    {
      id: "weeknight",
      name: "Weeknight dinners",
      count: recipeCount,
      poster: "/media/ube.jpg",
      target: "recipes",
    },
    {
      id: "places",
      name: "Places to try",
      count: spotCount,
      poster: "/media/truck.jpg",
      target: "spots",
    },
    {
      id: "saved",
      name: "Saved videos",
      count: savedList.length,
      poster: savedList[0]?.poster ?? "/media/noodles.jpg",
      target: "posts",
    },
  ];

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
            <button className="icon-btn ghost-light" onClick={() => setSettings(true)} aria-label="Settings">
              <Icon name="settings" size={20} />
            </button>
          </div>
        </div>
      </div>

      <div className="profile-head">
        <div className="profile-avatar">
          <Avatar name={profile.displayName} color={user.color} size={82} ring src={profile.avatarPoster} />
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
            <button className="loc-line" onClick={() => setLocOpen(true)}>
              <Icon name="pin" size={13} /> {store.location.label}
            </button>
            {profile.links.slice(0, 1).map((link) => (
              <button key={link.id} className="profile-link" onClick={copyProfileLink}>
                <Icon name="arrow" size={11} /> {link.label}
              </button>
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
          <strong>84.3K</strong>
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
        {tabs.map((t) => (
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
            </div>
          </>
        )}

        {tab === "private" && (
          <>
            <div className="privacy-note">
              <Icon name="lock" size={14} />
              <span>Private videos are visible only to you. Nobody is notified when you post one.</span>
            </div>
            <div className="post-grid">
              {privateVideos.map((p) => (
                <div className="post-tile locked" key={p.label}>
                  <img src={p.poster} alt="" />
                  <span className="lock-badge">
                    <Icon name="lock" size={11} /> Private
                  </span>
                  <span className="tile-label">{p.label}</span>
                </div>
              ))}
            </div>
            <div className="info-banner">
              <Icon name="sparkle" size={18} />
              <p>Move a private video to Videos any time from its menu. Drafts are kept for 30 days.</p>
            </div>
          </>
        )}

        {tab === "reposts" && (
          <>
            <div className="privacy-note">
              <Icon name="send" size={14} />
              <span>Reposts are public and appear on your profile with the original creator credited.</span>
            </div>
            <div className="post-grid">
              {reposts.map((v) =>
                v ? (
                  <button key={v.id} className="post-tile" onClick={() => navigate(`recipe/${v.id}`)}>
                    <img src={v.poster} alt="" />
                    <span className="repost-badge">
                      <Icon name="send" size={10} /> Reposted
                    </span>
                  </button>
                ) : null
              )}
            </div>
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
                <div className="playlist-strip">
                  {playlists.map((p) => (
                    <button key={p.id} className="playlist-card" onClick={() => setFavCat(p.target)}>
                      <img src={p.poster} alt="" />
                      <span className="playlist-body">
                        <strong>{p.name}</strong>
                        <span>{p.count} saved</span>
                      </span>
                    </button>
                  ))}
                </div>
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
                    body="Save a recipe card from any cooking video and the ingredients come with it."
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
                              <span className="muted small">{s.distanceKm} km</span>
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
                  {profile.likesPublic
                    ? "Public — anyone can see the videos you like"
                    : "Private — only you can see the videos you like"}
                </span>
              </div>
              <button
                className={`btn btn-sm ${profile.likesPublic ? "btn-ghost" : "btn-primary"}`}
                onClick={() => {
                  store.updateProfile({ likesPublic: !profile.likesPublic });
                  store.toast(profile.likesPublic ? "Likes are private again" : "Likes are public");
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

      <Sheet open={settings} onClose={() => setSettings(false)} title="Settings" full>
        <div className="settings">
          <h4 className="section-label">Appearance</h4>
          <div className="theme-choice">
            {(["dark", "light"] as const).map((t) => (
              <button key={t} className={store.theme === t ? "active" : ""} onClick={() => store.setTheme(t)}>
                <span className={`theme-swatch ${t}`} />
                <strong>{t === "dark" ? "Dark" : "Light"}</strong>
                <span className="muted small">{t === "dark" ? "Kitchen at night" : "Sunday morning"}</span>
                {store.theme === t && <Icon name="check" size={15} />}
              </button>
            ))}
          </div>

          <h4 className="section-label">Account</h4>
          <button className="list-row" onClick={() => navigate("edit-profile")}>
            <Icon name="user" size={17} /> Edit profile
            <Icon name="chevron" size={15} />
          </button>
          <button className="list-row" onClick={() => setLocOpen(true)}>
            <Icon name="pin" size={17} /> {store.location.label}
            <span className="muted small">{store.location.status === "granted" ? "Precise" : "City"}</span>
          </button>

          <h4 className="section-label">Notifications</h4>
          <label className="switch-row">
            <span>
              <strong>Recipe replies</strong>
              <span className="muted small">When a creator answers your comment</span>
            </span>
            <input type="checkbox" defaultChecked />
            <span className="switch" />
          </label>
          <label className="switch-row">
            <span>
              <strong>Nearby spots</strong>
              <span className="muted small">New gems within your radius</span>
            </span>
            <input type="checkbox" defaultChecked />
            <span className="switch" />
          </label>
          <label className="switch-row">
            <span>
              <strong>Analytics digests</strong>
              <span className="muted small">Weekly summary, once you unlock it</span>
            </span>
            <input type="checkbox" />
            <span className="switch" />
          </label>

          <h4 className="section-label">Trust &amp; safety</h4>
          <button className="list-row" onClick={() => store.toast("Moderation center: 0 reports against you")}>
            <Icon name="verified" size={17} /> Moderation center
          </button>
          <button className="list-row" onClick={() => store.toast("Report a problem — choose video, comment, or account")}>
            <Icon name="flame" size={17} /> Report a problem
          </button>
          <button className="list-row" onClick={() => store.toast("Food-safety guidelines opened")}>
            <Icon name="book" size={17} /> Food-safety guidelines
          </button>
          <button className="list-row" onClick={() => store.toast("Blocked accounts: none")}>
            <Icon name="lock" size={17} /> Blocked accounts
          </button>

          <h4 className="section-label">About</h4>
          <button className="list-row" onClick={() => store.toast("TABLE v0.2 — clickable prototype")}>
            <Icon name="sparkle" size={17} /> Version 0.2 (prototype)
          </button>
          <button
            className="list-row"
            onClick={() => {
              store.signOut();
              store.toast("Signed out");
            }}
          >
            <Icon name="arrow" size={17} /> Sign out
          </button>
        </div>
      </Sheet>

      <Sheet open={groceryOpen} onClose={() => setGroceryOpen(false)} title="Grocery list">
        <div className="grocery">
          <div className="grocery-head">
            <div>
              <strong>{groceryTotal} items</strong>
              <p className="muted small">From {box.length} saved recipes</p>
            </div>
          </div>
          {groceryGroups.length === 0 ? (
            <p className="muted small">Save a recipe and its ingredients land here.</p>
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
                  return (
                    <button
                      key={key}
                      className={`grocery-item${done ? " done" : ""}`}
                      onClick={() => store.toggleChecked(key)}
                    >
                      <span className="tick">{done && <Icon name="check" size={12} />}</span>
                      <span className="grocery-text">
                        {ing.qty !== null && <b>{scaleQty(ing.qty, 1)}</b>} {ing.unit} {ing.item}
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
                          .map(({ ing }) => `- ${scaleQty(ing.qty, 1)} ${ing.unit} ${ing.item}`)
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
  const { following, toggleFollow, toast } = useStore();
  const creator = creatorById(id);
  const theirVideos = videos.filter((v) => v.creatorId === creator.id);
  const isFollowing = Boolean(following[creator.id]);

  return (
    <div className="screen profile-screen">
      <div className="profile-cover creator-cover">
        <div className="cover-art" style={{ background: `linear-gradient(140deg, ${creator.color}, #131317)` }} />
        <div className="profile-cover-actions">
          <button className="icon-btn ghost-light" onClick={() => goBack("feed")} aria-label="Back">
            <Icon name="back" size={20} />
          </button>
          <button className="icon-btn ghost-light" onClick={() => toast("Profile link copied")} aria-label="Share">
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
          <strong>{theirVideos.length}</strong>
          <span>videos</span>
        </div>
        <div>
          <strong>{formatCount(theirVideos.reduce((n, v) => n + v.saves, 0))}</strong>
          <span>saves</span>
        </div>
      </div>
      <div className="profile-actions">
        <button
          className={`btn btn-sm ${isFollowing ? "btn-ghost" : "btn-primary"}`}
          onClick={() => {
            toggleFollow(creator.id);
            toast(isFollowing ? `Unfollowed @${creator.handle}` : `Following @${creator.handle} — their videos move up`);
          }}
        >
          {isFollowing ? "Following" : "Follow"}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => toast("Message request sent")}>
          <Icon name="send" size={15} /> Message
        </button>
      </div>

      <div className="profile-tabs centered">
        <button className="active">Videos</button>
        <button onClick={() => toast("Recipe box is private on profiles")}>Favorites</button>
      </div>

      <div className="profile-body">
        <div className="post-grid">
          {theirVideos.map((v) => (
            <button key={v.id} className="post-tile" onClick={() => navigate(`recipe/${v.id}`)}>
              <img src={v.poster} alt="" />
              <span>
                <Icon name="play" size={11} filled /> {formatCount(v.views)}
              </span>
            </button>
          ))}
        </div>
        {theirVideos.length === 0 && <p className="muted small pad">No videos yet.</p>}

        <section className="card">
          <div className="card-head">
            <h3>Where they eat</h3>
          </div>
          <p className="muted small">
            {creator.name} has tagged {theirVideos.filter((v) => v.spotId).length} spots.{" "}
            <button className="link-inline" onClick={() => navigate("spots")}>
              See them on the map
            </button>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
