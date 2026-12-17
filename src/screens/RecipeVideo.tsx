import { useMemo, useState } from "react";
import {
  commentsFor,
  creatorById,
  cultureById,
  productById,
  recipeById,
  spotById,
  tutorialById,
  videoById,
  videos,
} from "../data";
import { goBack, navigate } from "../router";
import { useStore } from "../store";
import type { Ingredient } from "../types";
import { Avatar, Chip, Icon, Sheet, Stars, Verified } from "../ui";
import { formatCount, priceLabel } from "../utils";
import { distanceLabel, formatTemperature, ingredientLine, shownAmount } from "../units";
import { ShareSheet } from "../sheets";

const aisleOrder: Ingredient["aisle"][] = [
  "Produce",
  "Meat & seafood",
  "Dairy & eggs",
  "Bakery",
  "Pantry",
  "Frozen",
];

/** Real posts use a uuid. Seeded videos use ids like v-kfc. */
const POST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function RecipeVideo({ id }: { id: string }) {
  const store = useStore();
  const units = store.prefs.units;
  const video = videoById(id);
  const recipe = recipeById(video?.recipeId);
  const [servings, setServings] = useState(recipe?.servings ?? 2);
  const [paused, setPaused] = useState(false);
  const [share, setShare] = useState(false);
  const [grocery, setGrocery] = useState(false);

  const grouped = useMemo(() => {
    if (!recipe) return [];
    return aisleOrder
      .map((aisle) => ({ aisle, items: recipe.ingredients.filter((i) => i.aisle === aisle) }))
      .filter((g) => g.items.length > 0);
  }, [recipe]);

  if (!video) {
    return (
      <div className="screen">
        <button className="icon-btn pad-top" onClick={() => navigate("feed")} aria-label="Back">
          <Icon name="back" />
        </button>
        <p className="muted pad">That video is no longer available.</p>
      </div>
    );
  }

  const creator = creatorById(video.creatorId);
  const spot = spotById(video.spotId);
  const product = productById(video.productId);
  const tutorial = tutorialById(video.tutorialId);
  const culture = cultureById(video.cultureId);
  const isLiked = Boolean(store.liked[video.id]);
  const isSaved = Boolean(store.savedVideos[video.id]);
  const isFollowing = Boolean(store.following[creator.id]);
  const inBox = Boolean(store.recipeBox[video.recipeId ?? ""]);
  const factor = recipe ? servings / recipe.servings : 1;
  const topComments = commentsFor(video.id).slice(0, 2);

  return (
    <div className="screen detail-screen">
      <div className="video-hero">
        <img src={video.poster} alt="" className="hero-img" style={{ animationPlayState: paused ? "paused" : "running" }} />
        <div className="hero-shade" />
        <div className="hero-top">
          <button className="glass-btn" onClick={() => goBack("feed")} aria-label="Back">
            <Icon name="back" size={20} />
          </button>
          <div className="hero-top-right">
            <button
              className={`glass-btn${isSaved ? " on" : ""}`}
              onClick={() => {
                store.toggleSavedVideo(video.id);
                store.toast(isSaved ? "Removed from Saved" : "Saved to your videos");
              }}
              aria-label="Save video"
            >
              <Icon name="bookmark" size={19} filled={isSaved} />
            </button>
            <button className="glass-btn" onClick={() => setShare(true)} aria-label="Share">
              <Icon name="share" size={19} />
            </button>
          </div>
        </div>

        <button className="hero-play" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"}>
          <Icon name={paused ? "play" : "pause"} size={26} filled={paused} />
        </button>

        <div className="hero-bottom">
          <div className="hero-tags">
            <Chip active>{video.cuisine}</Chip>
            {video.diets.slice(0, 2).map((d) => (
              <Chip key={d}>{d}</Chip>
            ))}
            {video.rating && <span className="hero-rating"><Stars value={video.rating} /></span>}
          </div>
          <div className="hero-progress">
            <i style={{ width: paused ? "22%" : "38%" }} />
          </div>
          <div className="hero-time">
            <span>{paused ? "0:18" : "0:31"}</span>
            <span>0:{String(video.duration).padStart(2, "0")}</span>
          </div>
        </div>
      </div>

      <div className="detail-body">
        <div className="detail-creator">
          <button className="detail-creator-id" onClick={() => navigate(`creator/${creator.id}`)}>
            <Avatar name={creator.name} color={creator.color} size={44} />
            <span>
              <span className="handle">
                @{creator.handle} {creator.verified && <Verified />}
              </span>
              <span className="muted small">
                {creator.name} · {video.posted} · {video.locationLabel}
              </span>
            </span>
          </button>
          <button
            className={`follow-btn${isFollowing ? " following" : ""}`}
            onClick={() => {
              store.toggleFollow(creator.id);
              store.toast(isFollowing ? `Unfollowed @${creator.handle}` : `Following @${creator.handle}`);
            }}
          >
            {isFollowing ? "Following" : "Follow"}
          </button>
        </div>

        {video.sponsored && (
          <span className="sponsored-pill">
            <Icon name="tag" size={12} /> Sponsored · Paid partnership with {product?.brand ?? "brand"}
          </span>
        )}

        <p className="detail-caption">
          {video.caption}{" "}
          {video.tags.map((t) => (
            <span key={t} className="hashtag">
              {t}{" "}
            </span>
          ))}
        </p>

        <div className="detail-stats">
          <span>
            <Icon name="eye" size={15} /> {formatCount(video.views)} views
          </span>
          <span>
            <Icon name="bookmark" size={15} /> {formatCount(video.saves)} saves
          </span>
          <span>
            <Icon name="music" size={15} /> {video.sound}
          </span>
        </div>

        {tutorial && (
          <section className="card">
            <div className="card-head">
              <div>
                <span className="eyebrow">Tutorial</span>
                <h2>{tutorial.title}</h2>
              </div>
              <Chip active>{tutorial.difficulty}</Chip>
            </div>
            <div className="chapters">
              {tutorial.chapters.map((c) => (
                <button
                  key={c.at}
                  className="chapter"
                  onClick={() => store.toast(`Jumped to ${c.at}, ${c.label}`)}
                >
                  <span className="chapter-time">{c.at}</span>
                  <span>{c.label}</span>
                  <Icon name="play" size={13} filled />
                </button>
              ))}
            </div>
            <button className="btn btn-ghost btn-block" onClick={() => store.toast("Chapter saved")}>
              Save this tutorial
            </button>
          </section>
        )}

        {recipe ? (
          <section className="card recipe-card">
            <div className="card-head">
              <div>
                <span className="eyebrow">Recipe card · attached</span>
                <h2>{recipe.title}</h2>
              </div>
              <span className="recipe-chef-badge">
                <Icon name="utensils" size={15} /> {recipe.cuisine}
              </span>
            </div>

            <div className="recipe-meta">
              <div className="recipe-meta-cell">
                <span className="label">Servings</span>
                <div className="stepper">
                  <button
                    onClick={() => setServings((s) => Math.max(1, s - 1))}
                    aria-label="Fewer servings"
                    disabled={servings <= 1}
                  >
                    −
                  </button>
                  <strong>{servings}</strong>
                  <button onClick={() => setServings((s) => Math.min(24, s + 1))} aria-label="More servings">
                    +
                  </button>
                </div>
              </div>
              <div className="recipe-meta-cell">
                <span className="label">Prep</span>
                <strong>{recipe.prepMin} min</strong>
              </div>
              <div className="recipe-meta-cell">
                <span className="label">Cook</span>
                <strong>{recipe.cookMin} min</strong>
              </div>
              <div className="recipe-meta-cell">
                <span className="label">Level</span>
                <strong>{recipe.difficulty}</strong>
              </div>
            </div>

            <div className="recipe-actions">
              <button
                className={`btn ${inBox ? "btn-ghost" : "btn-primary"}`}
                onClick={() => {
                  store.toggleRecipe(recipe.id);
                  store.toast(inBox ? "Removed from recipe box" : "Saved to your recipe box");
                }}
              >
                <Icon name="bookmark" size={17} filled={inBox} /> {inBox ? "In your recipe box" : "Save to recipe box"}
              </button>
              <button className="btn btn-ghost" onClick={() => setGrocery(true)}>
                <Icon name="cart" size={17} /> Grocery list
              </button>
            </div>

            <div className="recipe-allergens">
              <span className="label">Allergens</span>
              {video.allergens.length ? (
                video.allergens.map((a) => <Chip key={a} tone="muted">{a}</Chip>)
              ) : (
                <Chip tone="muted">None listed</Chip>
              )}
              {video.diets.map((d) => (
                <Chip key={d} active>
                  {d}
                </Chip>
              ))}
            </div>

            <h3 className="section-label">Ingredients</h3>
            <ul className="ingredients">
              {recipe.ingredients.map((ing, i) => {
                const key = `${recipe.id}:${i}`;
                const done = Boolean(store.checked[key]);
                const amount = shownAmount(ing.qty, ing.unit, factor, units.recipes);
                return (
                  <li key={key}>
                    <button className={`ingredient${done ? " done" : ""}`} onClick={() => store.toggleChecked(key)}>
                      <span className="tick">{done && <Icon name="check" size={12} />}</span>
                      <span className="ingredient-text">
                        {ing.qty !== null && <b>{amount.qty}</b>} {amount.unit} {ing.item}
                      </span>
                      <span className="aisle">{ing.aisle}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {servings !== recipe.servings && (
              <p className="scaled-note">
                Quantities scaled for {servings} servings (was {recipe.servings}).
              </p>
            )}

            <h3 className="section-label">Steps</h3>
            <ol className="steps">
              {recipe.steps.map((s, i) => (
                <li key={i}>
                  <span className="step-num">{i + 1}</span>
                  <p>{formatTemperature(s, units.temperature)}</p>
                </li>
              ))}
            </ol>

            <div className="creator-note">
              <Icon name="sparkle" size={16} />
              <p>
                <strong>From {creator.name}</strong> {recipe.note}
              </p>
            </div>

            <button className="btn btn-quiet btn-block" onClick={() => store.toast("Cook mode on")}>
              Start cook mode
            </button>
          </section>
        ) : (
          <section className="card">
            <span className="eyebrow">No recipe attached</span>
            <h2 className="no-recipe-title">Watch and learn</h2>
            <p className="muted small">Ask in the comments.</p>
          </section>
        )}

        {culture && (
          <section className="card culture-note">
            <span className="eyebrow">Food culture · {culture.country}</span>
            <h2>{culture.name}</h2>
            <p>{culture.blurb}</p>
            <div className="culture-dishes">
              {culture.dishes.map((d) => (
                <Chip key={d} tone="muted">
                  {d}
                </Chip>
              ))}
            </div>
            <button className="btn btn-ghost" onClick={() => navigate(`culture/${culture.id}`)}>
              Explore {culture.name} <Icon name="chevron" size={15} />
            </button>
          </section>
        )}

        {spot && (
          <section className="card attach-card">
            <span className="eyebrow">Tagged location</span>
            <button className="spot-mini" onClick={() => navigate(`spot/${spot.id}`)}>
              <img src={spot.photo} alt="" />
              <span className="spot-mini-body">
                <strong>{spot.name}</strong>
                <span className="muted small">
                  {spot.type} · {spot.cuisine} · {priceLabel(spot.price)}
                </span>
                <span className="spot-mini-row">
                  <Stars value={spot.rating} count={spot.reviews} />
                  <span className={spot.openNow ? "open" : "closed"}>{spot.openNow ? "Open now" : "Closed"}</span>
                  <span className="muted small">{distanceLabel(spot.distanceKm, units.distance)}</span>
                </span>
              </span>
              <Icon name="chevron" size={16} />
            </button>
          </section>
        )}

        {product && (
          <section className="card attach-card">
            <span className="eyebrow">{product.sponsored ? "Sponsored product" : "Affiliate product"}</span>
            <button className="product-mini" onClick={() => navigate(`shop/${product.id}`)}>
              <img src={product.image} alt="" />
              <span>
                <strong>{product.name}</strong>
                <span className="muted small">{product.brand}</span>
                <span className="product-price">${product.price}</span>
              </span>
              <Icon name="arrow" size={16} />
            </button>
            <p className="fine-print">
              TABLE earns a commission on affiliate links. Sponsored placements are always labeled.
            </p>
          </section>
        )}

        <section className="card comments-preview">
          <div className="card-head">
            <h2>{formatCount(video.comments)} comments</h2>
            <button className="text-btn" onClick={() => store.toast(`Comments opened for ${video.id}`)}>
              View all
            </button>
          </div>
          {topComments.map((c) => (
            <div className="comment condensed" key={c.id}>
              <Avatar name={c.author} color="#6b5a4a" size={30} />
              <div className="comment-main">
                <div className="comment-head">
                  <strong>@{c.handle}</strong>
                  <span className="comment-time">{c.time}</span>
                </div>
                <p>{c.text}</p>
              </div>
            </div>
          ))}
        </section>

        <section className="related">
          <div className="card-head">
            <h2>Cook this next</h2>
            <button className="text-btn" onClick={() => navigate("section/recipes")}>
              All recipes
            </button>
          </div>
          <div className="h-scroll">
            {videos
              .filter((v) => v.id !== video.id && v.recipeId)
              .slice(0, 3)
              .map((v) => (
                <button key={v.id} className="mini-video" onClick={() => navigate(`recipe/${v.id}`)}>
                  <img src={v.poster} alt="" />
                  <span className="mini-video-meta">
                    <strong>{recipeById(v.recipeId)?.title}</strong>
                    <span className="muted small">
                      {creatorById(v.creatorId).handle} · {formatCount(v.saves)} saves
                    </span>
                  </span>
                </button>
              ))}
          </div>
        </section>

        <div className="detail-footer">
          <button
            className={`btn ${isLiked ? "btn-ghost" : "btn-primary"}`}
            onClick={() => store.toggleLike(video.id)}
          >
            <Icon name="heart" size={18} filled={isLiked} /> {formatCount(video.likes + (isLiked ? 1 : 0))}
          </button>
          <button className="btn btn-ghost" onClick={() => setShare(true)}>
            <Icon name="share" size={18} /> Share
          </button>
          {POST_ID.test(video.id) && !video.duetsOff ? (
            <button className="btn btn-ghost" onClick={() => navigate(`duet/${video.id}`)}>
              <Icon name="users" size={18} /> Duet
            </button>
          ) : (
            <button className="btn btn-ghost" onClick={() => store.toast("Reply recorded")}>
              <Icon name="users" size={18} /> Duet
            </button>
          )}
        </div>
      </div>

      <ShareSheet open={share} onClose={() => setShare(false)} title={video.caption} sponsored={video.sponsored} />

      <Sheet open={grocery} onClose={() => setGrocery(false)} title="Grocery list" full>
        {recipe && (
          <div className="grocery">
            <div className="grocery-head">
              <p className="muted small">
                {recipe.title} · {servings} servings
              </p>
              <strong>{recipe.ingredients.length} items</strong>
            </div>
            {grouped.map((g) => (
              <div className="grocery-group" key={g.aisle}>
                <h4>{g.aisle}</h4>
                {g.items.map((ing) => {
                  const idx = recipe.ingredients.indexOf(ing);
                  const key = `${recipe.id}:${idx}`;
                  const done = Boolean(store.checked[key]);
                  const amount = shownAmount(ing.qty, ing.unit, factor, units.recipes);
                  return (
                    <button key={key} className={`grocery-item${done ? " done" : ""}`} onClick={() => store.toggleChecked(key)}>
                      <span className="tick">{done && <Icon name="check" size={12} />}</span>
                      <span>
                        {ing.qty !== null && <b>{amount.qty}</b>} {amount.unit} {ing.item}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="grocery-actions">
              <button
                className="btn btn-ghost"
                onClick={() => {
                  const text = grouped
                    .map(
                      (g) =>
                        `${g.aisle}\n${g.items
                          .map((i) => `- ${ingredientLine(i.qty, i.unit, i.item, factor, units.recipes)}`)
                          .join("\n")}`
                    )
                    .join("\n\n");
                  navigator.clipboard?.writeText(text).catch(() => {});
                  store.toast("Grocery list copied");
                }}
              >
                <Icon name="arrow" size={16} /> Copy list
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  if (!inBox) store.toggleRecipe(recipe.id);
                  store.toast("Added to Grocery in Saved");
                  setGrocery(false);
                }}
              >
                <Icon name="cart" size={16} /> Add to Grocery
              </button>
            </div>
            <p className="fine-print">Prices not included. This is a list, not an order.</p>
          </div>
        )}
      </Sheet>
    </div>
  );
}
