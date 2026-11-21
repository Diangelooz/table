import { useState } from "react";
import {
  challenges,
  creatorById,
  cultures,
  hacks,
  products,
  recipes,
  spotById,
  tutorials,
  videoById,
  videos,
} from "../data";
import { goBack, navigate } from "../router";
import { useStore } from "../store";
import type { Hack } from "../types";
import { Avatar, Chip, EmptyState, Icon, ScreenHeader, Sheet, Stars, Verified } from "../ui";
import type { IconName } from "../ui";
import { formatCount, priceLabel } from "../utils";

export const sectionMeta: { key: string; title: string; blurb: string; cover: string; icon: IconName }[] = [
  { key: "recipes", title: "Recipes", blurb: "Cook-alongs with full cards", cover: "/media/noodles.jpg", icon: "book" },
  { key: "spots", title: "Local Spots", blurb: "Trucks, gems, and counters", cover: "/media/truck.jpg", icon: "pin" },
  { key: "reviews", title: "Reviews & Mukbangs", blurb: "Honest verdicts, big bites", cover: "/media/birria.jpg", icon: "star" },
  { key: "tutorials", title: "Tutorials", blurb: "Technique, chapter by chapter", cover: "/media/knife.jpg", icon: "utensils" },
  { key: "challenges", title: "Challenges", blurb: "Compete with the feed", cover: "/media/smashburger.jpg", icon: "flame" },
  { key: "hacks", title: "Hacks", blurb: "Shortcuts that actually work", cover: "/media/ube.jpg", icon: "lightning" },
  { key: "culture", title: "Food Culture", blurb: "Cuisines, regions, traditions", cover: "/media/tlayuda.jpg", icon: "compass" },
  { key: "shop", title: "Shop", blurb: "Gear, clearly labeled", cover: "/media/kfc.jpg", icon: "cart" },
];

export function SectionScreen({ section }: { section: string }) {
  const meta = sectionMeta.find((s) => s.key === section) ?? sectionMeta[0];
  return (
    <div className="screen section-screen">
      <ScreenHeader
        title={meta.title}
        subtitle={meta.blurb}
        onBack={() => goBack("spots")}
      />
      <div className="section-body">
        {section === "recipes" && <RecipesSection />}
        {section === "reviews" && <ReviewsSection />}
        {section === "tutorials" && <TutorialsSection />}
        {section === "challenges" && <ChallengesSection />}
        {section === "hacks" && <HacksSection />}
        {section === "culture" && <CultureSection />}
        {section === "shop" && <ShopSection />}
        {!["recipes", "reviews", "tutorials", "challenges", "hacks", "culture", "shop"].includes(section) && (
          <EmptyState title="Nothing here yet" body="This section is still being plated." />
        )}
      </div>
    </div>
  );
}

function RecipesSection() {
  const { recipeBox, toggleRecipe, toast } = useStore();
  const [filter, setFilter] = useState("All");
  const recipeVideos = videos.filter((v) => v.recipeId);

  const filtered = recipeVideos.filter((v) => {
    const r = recipes.find((x) => x.id === v.recipeId)!;
    if (filter === "Under 30 min") return r.prepMin + r.cookMin <= 30;
    if (filter === "Easy") return r.difficulty === "Easy";
    if (filter === "Vegetarian") return v.diets.includes("Vegetarian") || v.diets.includes("Vegan");
    if (filter === "Gluten-free") return v.diets.includes("Gluten-free");
    return true;
  });

  return (
    <>
      <div className="chip-row scroll">
        {["All", "Under 30 min", "Easy", "Vegetarian", "Gluten-free"].map((f) => (
          <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>
            {f}
          </Chip>
        ))}
      </div>

      <div className="recipe-grid">
        {filtered.map((v) => {
          const r = recipes.find((x) => x.id === v.recipeId)!;
          const saved = Boolean(recipeBox[r.id]);
          return (
            <article className="recipe-tile" key={v.id}>
              <button className="recipe-tile-media" onClick={() => navigate(`recipe/${v.id}`)}>
                <img src={v.poster} alt="" />
                <span className="recipe-tile-time">
                  <Icon name="clock" size={11} /> {r.prepMin + r.cookMin} min
                </span>
              </button>
              <div className="recipe-tile-body">
                <button onClick={() => navigate(`recipe/${v.id}`)}>
                  <strong>{r.title}</strong>
                  <span className="muted small">
                    @{creatorById(v.creatorId).handle} · {r.servings} servings
                  </span>
                </button>
                <div className="recipe-tile-actions">
                  <span className="muted small">
                    {r.difficulty} · {formatCount(v.saves)} saves
                  </span>
                  <button
                    className={`save-round${saved ? " on" : ""}`}
                    onClick={() => {
                      toggleRecipe(r.id);
                      toast(saved ? "Removed from recipe box" : "Saved to your recipe box");
                    }}
                    aria-label={saved ? "Remove from recipe box" : "Save recipe"}
                  >
                    <Icon name="bookmark" size={16} filled={saved} />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="info-banner">
        <Icon name="sparkle" size={18} />
        <p>
          Every recipe video can generate a grocery list. Save two recipes and TABLE merges the aisles for you.
        </p>
      </div>
    </>
  );
}

function ReviewsSection() {
  const [sort, setSort] = useState<"honest" | "rating">("honest");
  const reviews = videos
    .filter((v) => v.kind === "review")
    .sort((a, b) => (sort === "rating" ? (b.rating ?? 0) - (a.rating ?? 0) : b.saves - a.saves));
  const topSpots = [...new Set(reviews.map((r) => r.spotId))]
    .map((id) => spotById(id))
    .filter((s) => Boolean(s))
    .sort((a, b) => (b?.rating ?? 0) - (a?.rating ?? 0));

  return (
    <>
      <div className="trust-banner">
        <Icon name="verified" size={18} />
        <p>
          <strong>Honest review badge</strong> means the creator paid for the meal and disclosed any comped items.
        </p>
      </div>

      <div className="chip-row scroll">
        <Chip active={sort === "honest"} onClick={() => setSort("honest")}>
          Honest reviews
        </Chip>
        <Chip active={sort === "rating"} onClick={() => setSort("rating")}>
          Highest rated
        </Chip>
        {["Mexican", "American"].map((c) => (
          <Chip key={c}>{c}</Chip>
        ))}
      </div>

      <div className="review-feed">
        {reviews.map((v) => {
          const c = creatorById(v.creatorId);
          return (
            <article className="review-card" key={v.id}>
              <button className="review-media" onClick={() => navigate(`recipe/${v.id}`)}>
                <img src={v.poster} alt="" />
                <span className="review-rating">
                  <Icon name="star" size={13} filled /> {v.rating?.toFixed(1)}
                </span>
                <span className="review-badges">
                  {v.badges?.map((b) => (
                    <span key={b} className="badge-honest">
                      {b}
                    </span>
                  ))}
                </span>
              </button>
              <div className="review-body">
                <div className="review-creator">
                  <Avatar name={c.name} color={c.color} size={30} />
                  <span className="small">
                    @{c.handle} {c.verified && <Verified />}
                  </span>
                  <span className="muted small">· {v.posted}</span>
                </div>
                <p>{v.caption}</p>
                <div className="review-actions">
                  <span className="muted small">
                    <Icon name="eye" size={13} /> {formatCount(v.views)}
                  </span>
                  <span className="muted small">
                    <Icon name="bookmark" size={13} /> {formatCount(v.saves)}
                  </span>
                  <button className="text-btn" onClick={() => navigate(`recipe/${v.id}`)}>
                    Full verdict <Icon name="chevron" size={13} />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <section className="sub-section">
        <div className="section-title">
          <h2>Top rated near you</h2>
          <span className="muted small">From reviews</span>
        </div>
        {topSpots.map((s) =>
          s ? (
            <button key={s.id} className="rank-row" onClick={() => navigate(`spot/${s.id}`)}>
              <img src={s.photo} alt="" />
              <span className="rank-body">
                <strong>{s.name}</strong>
                <span className="muted small">
                  {s.cuisine} · {priceLabel(s.price)} · {s.distanceKm} km
                </span>
              </span>
              <Stars value={s.rating} count={s.reviews} />
            </button>
          ) : null
        )}
      </section>
    </>
  );
}

function TutorialsSection() {
  const [level, setLevel] = useState("All");
  const filtered = tutorials.filter((t) => level === "All" || t.difficulty === level);

  return (
    <>
      <div className="chip-row scroll">
        {["All", "Beginner", "Intermediate", "Advanced"].map((l) => (
          <Chip key={l} active={level === l} onClick={() => setLevel(l)}>
            {l}
          </Chip>
        ))}
      </div>

      <div className="tutorial-list">
        {filtered.map((t) => {
          const v = videoById(t.videoId);
          const c = creatorById(v?.creatorId);
          return (
            <article className="tutorial-card" key={t.id}>
              <button className="tutorial-media" onClick={() => navigate(`recipe/${t.videoId}`)}>
                <img src={v?.poster} alt="" />
                <span className="tutorial-play">
                  <Icon name="play" size={16} filled />
                </span>
                <span className="tutorial-duration">{v?.duration}s</span>
              </button>
              <div className="tutorial-body">
                <div className="tutorial-head">
                  <span className="eyebrow">{t.skill}</span>
                  <Chip active>{t.difficulty}</Chip>
                </div>
                <h3>{t.title}</h3>
                <div className="tutorial-creator">
                  <Avatar name={c.name} color={c.color} size={24} />
                  <span className="muted small">@{c.handle}</span>
                </div>
                <div className="chapters compact">
                  {t.chapters.map((ch) => (
                    <button key={ch.at} className="chapter" onClick={() => navigate(`recipe/${t.videoId}`)}>
                      <span className="chapter-time">{ch.at}</span>
                      <span>{ch.label}</span>
                      <Icon name="chevron" size={12} />
                    </button>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="info-banner">
        <Icon name="chart" size={18} />
        <p>Finish a tutorial and it gets marked complete. Your profile tracks the techniques you've learned.</p>
      </div>
    </>
  );
}

function ChallengesSection() {
  const { joined, toggleJoin, toast } = useStore();
  const [submitFor, setSubmitFor] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [submissions, setSubmissions] = useState<Record<string, number>>({});

  const active = challenges.find((c) => c.id === submitFor);

  return (
    <>
      <div className="challenge-hero">
        <span className="eyebrow">This week on TABLE</span>
        <h2>Cook it, film it, beat the feed.</h2>
        <p className="muted small">
          Three live challenges. Winners get featured on For You and a cash prize. One entry per challenge per week.
        </p>
      </div>

      {challenges.map((c) => {
        const isJoined = Boolean(joined[c.id]);
        const count = submissions[c.id] ?? 0;
        return (
          <article className="challenge-card" key={c.id}>
            <div className="challenge-cover">
              <img src={c.cover} alt="" />
              <div className="challenge-cover-shade" />
              <div className="challenge-cover-text">
                <span className="challenge-hashtag">{c.hashtag}</span>
                <h3>{c.title}</h3>
              </div>
              <span className="challenge-ends">
                <Icon name="clock" size={12} /> {c.ends}
              </span>
            </div>
            <div className="challenge-body">
              <p>{c.blurb}</p>
              <div className="challenge-stats">
                <span>
                  <Icon name="users" size={14} /> {formatCount(c.entries)} entries
                </span>
                <span>
                  <Icon name="dollar" size={14} /> {c.prize}
                </span>
              </div>

              <div className="leaderboard">
                <div className="section-title tight">
                  <h4>Leaderboard</h4>
                  <span className="muted small">Ranked by saves</span>
                </div>
                {c.leaderboard.map((row, i) => {
                  const cr = creatorById(row.creatorId);
                  return (
                    <button key={row.creatorId} className="leader-row" onClick={() => navigate(`creator/${cr.id}`)}>
                      <span className={`rank-badge r${i + 1}`}>{i + 1}</span>
                      <Avatar name={cr.name} color={cr.color} size={28} />
                      <span className="leader-name">
                        <strong>@{cr.handle}</strong>
                        <span className="muted small">{row.score}</span>
                      </span>
                      <span className="muted small">{formatCount(row.views)} views</span>
                    </button>
                  );
                })}
              </div>

              <div className="challenge-actions">
                <button
                  className={`btn ${isJoined ? "btn-ghost" : "btn-primary"}`}
                  onClick={() => {
                    toggleJoin(c.id);
                    toast(isJoined ? `Left ${c.hashtag}` : `Joined ${c.hashtag} — submit by ${c.ends}`);
                  }}
                >
                  <Icon name="flame" size={16} filled={isJoined} /> {isJoined ? "Joined" : "Join challenge"}
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    setSubmitFor(c.id);
                    setCaption("");
                  }}
                >
                  <Icon name="camera" size={16} /> Submit entry
                </button>
              </div>
              <p className="fine-print">
                {isJoined
                  ? `You're in. ${count} of 1 weekly entries used.`
                  : "Joining adds the hashtag to your Create screen and tracks your entry."}
              </p>
            </div>
          </article>
        );
      })}

      <Sheet open={Boolean(submitFor)} onClose={() => setSubmitFor(null)} title={active ? `Submit to ${active.hashtag}` : "Submit"} full>
        {active && (
          <div className="challenge-submit">
            <div className="submit-drop">
              <Icon name="camera" size={26} />
              <strong>Pick a video from this week</strong>
              <span className="muted small">Entries must be new, filmed after the challenge opened.</span>
              <button className="btn btn-ghost btn-sm" onClick={() => navigate("create")}>
                Open camera
              </button>
            </div>
            <label className="field">
              <span>Entry caption</span>
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={`${active.hashtag} my take on ${active.title.toLowerCase()}…`}
                rows={3}
              />
            </label>
            <div className="submit-checks">
              <label className="check-row">
                <input type="checkbox" defaultChecked /> <span>I filmed this myself and it's under 3 minutes</span>
              </label>
              <label className="check-row">
                <input type="checkbox" defaultChecked /> <span>I followed safe food handling (no raw-meat cross-contact)</span>
              </label>
              <label className="check-row">
                <input type="checkbox" /> <span>This entry contains a paid partnership (will be labeled)</span>
              </label>
            </div>
            <button
              className="btn btn-primary btn-block"
              disabled={!caption.trim()}
              onClick={() => {
                setSubmissions((s) => ({ ...s, [active.id]: (s[active.id] ?? 0) + 1 }));
                if (!joined[active.id]) toggleJoin(active.id);
                toast("Entry submitted — it appears on the leaderboard after review");
                setSubmitFor(null);
              }}
            >
              Submit entry
            </button>
            <p className="fine-print">
              Entries are checked for food-safety and originality before ranking. One per creator per week.
            </p>
          </div>
        )}
      </Sheet>
    </>
  );
}

const hackCategories: Hack["category"][] = ["Prep", "Storage", "Heat", "Baking", "Cleanup", "Shopping"];

function HacksSection() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const filtered = hacks.filter((h) => {
    if (cat !== "All" && h.category !== cat) return false;
    if (!q.trim()) return true;
    const n = q.toLowerCase();
    return h.title.toLowerCase().includes(n) || h.blurb.toLowerCase().includes(n);
  });

  return (
    <>
      <label className="search">
        <Icon name="search" size={17} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hacks by problem" aria-label="Search hacks" />
        {q && (
          <button className="search-clear" onClick={() => setQ("")} aria-label="Clear">
            <Icon name="close" size={13} />
          </button>
        )}
      </label>
      <div className="chip-row scroll">
        <Chip active={cat === "All"} onClick={() => setCat("All")}>
          All
        </Chip>
        {hackCategories.map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(c)}>
            {c}
          </Chip>
        ))}
      </div>

      <div className="hack-list">
        {filtered.map((h) => {
          const v = videoById(h.videoId);
          const c = creatorById(v?.creatorId);
          return (
            <article className="hack-card" key={h.id}>
              <button className="hack-media" onClick={() => navigate(`recipe/${h.videoId}`)}>
                <img src={v?.poster} alt="" />
                <span className="hack-play">
                  <Icon name="play" size={13} filled />
                </span>
              </button>
              <div className="hack-body">
                <span className="eyebrow">{h.category}</span>
                <h3>{h.title}</h3>
                <p>{h.blurb}</p>
                <div className="hack-foot">
                  <span className="muted small">@{c.handle} · {v?.duration}s</span>
                  <button className="text-btn" onClick={() => navigate(`recipe/${h.videoId}`)}>
                    Watch <Icon name="chevron" size={13} />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
        {filtered.length === 0 && (
          <EmptyState icon="lightning" title="No hack for that" body="Try a broader word — “freeze”, “reheat”, “sharpen”." />
        )}
      </div>
    </>
  );
}

function CultureSection() {
  const [dimension, setDimension] = useState<"Cuisine" | "Country" | "Region">("Cuisine");
  const [filter, setFilter] = useState("All");

  const key = dimension === "Country" ? "country" : dimension === "Region" ? "region" : "name";
  const values = ["All", ...Array.from(new Set(cultures.map((c) => (dimension === "Cuisine" ? c.name : c[key as "country" | "region"]))))];

  const filtered = cultures.filter((c) => {
    if (filter === "All") return true;
    if (dimension === "Cuisine") return c.name === filter;
    if (dimension === "Country") return c.country === filter;
    return c.region === filter;
  });

  return (
    <>
      <div className="segmented full">
        {(["Cuisine", "Country", "Region"] as const).map((d) => (
          <button
            key={d}
            className={dimension === d ? "active" : ""}
            onClick={() => {
              setDimension(d);
              setFilter("All");
            }}
          >
            By {d.toLowerCase()}
          </button>
        ))}
      </div>

      <div className="chip-row scroll">
        {values.map((v) => (
          <Chip key={v} active={filter === v} onClick={() => setFilter(v)}>
            {v}
          </Chip>
        ))}
      </div>

      {filtered.map((c) => {
        const cr = creatorById(c.creatorId);
        return (
          <article className="culture-card" key={c.id}>
            <button className="culture-media" onClick={() => navigate(`culture/${c.id}`)}>
              <img src={c.cover} alt="" />
              <span className="culture-shade" />
              <span className="culture-title">
                <span className="eyebrow">
                  {c.country} · {c.region}
                </span>
                <h3>{c.name}</h3>
              </span>
            </button>
            <div className="culture-body">
              <p>{c.blurb}</p>
              <div className="chip-row">
                {c.dishes.map((d) => (
                  <Chip key={d} tone="muted">
                    {d}
                  </Chip>
                ))}
              </div>
              <div className="culture-creator">
                <Avatar name={cr.name} color={cr.color} size={30} />
                <span className="small">
                  Spotlight: <strong>@{cr.handle}</strong>
                </span>
                <button className="text-btn" onClick={() => navigate(`creator/${cr.id}`)}>
                  Profile <Icon name="chevron" size={12} />
                </button>
              </div>
              <button className="btn btn-ghost btn-block" onClick={() => navigate(`culture/${c.id}`)}>
                Explore {c.name} <Icon name="arrow" size={15} />
              </button>
            </div>
          </article>
        );
      })}

      <div className="info-banner">
        <Icon name="compass" size={18} />
        <p>
          Cultural context is written with creator input. TABLE credits the tradition behind a dish — it doesn't
          rebrand it.
        </p>
      </div>
    </>
  );
}

function ShopSection() {
  const { toast } = useStore();
  const [category, setCategory] = useState("All");
  const cats = ["All", "Knives", "Cookware", "Pantry", "Tableware"];
  const filtered = products.filter((p) => category === "All" || p.category === category);

  return (
    <>
      <div className="disclosure">
        <Icon name="tag" size={16} />
        <p>
          <strong>Sponsored and affiliate content is labeled.</strong> TABLE earns a commission on affiliate links;
          creators always disclose paid partnerships in the video.
        </p>
      </div>

      <div className="chip-row scroll">
        {cats.map((c) => (
          <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
            {c}
          </Chip>
        ))}
      </div>

      <div className="product-grid">
        {filtered.map((p) => {
          const v = videoById(p.videoId);
          const c = creatorById(v?.creatorId);
          return (
            <article className="product-card" key={p.id}>
              <button className="product-media" onClick={() => navigate(`shop/${p.id}`)}>
                <img src={p.image} alt="" />
                <span className={`product-label ${p.sponsored ? "sponsored" : "affiliate"}`}>
                  {p.sponsored ? "Sponsored" : "Affiliate"}
                </span>
              </button>
              <div className="product-body">
                <span className="muted small">{p.brand}</span>
                <button className="product-name" onClick={() => navigate(`shop/${p.id}`)}>
                  {p.name}
                </button>
                <div className="product-row">
                  <strong>${p.price}</strong>
                  <Stars value={p.rating} />
                </div>
                <div className="product-creator">
                  <Avatar name={c.name} color={c.color} size={20} />
                  <span className="muted small">@{c.handle}</span>
                </div>
                <button
                  className="btn btn-primary btn-sm btn-block"
                  onClick={() => {
                    toast(`Product page opened — ${p.brand} handles checkout`);
                  }}
                >
                  View product
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="info-banner">
        <Icon name="dollar" size={18} />
        <p>Creators see click-throughs and affiliate earnings for every product they tag, per video.</p>
      </div>
    </>
  );
}

export function ProductScreen({ id }: { id: string }) {
  const { toast } = useStore();
  const product = products.find((p) => p.id === id) ?? products[0];
  const video = videoById(product.videoId);
  const creator = creatorById(video?.creatorId);
  const related = products.filter((p) => p.id !== product.id).slice(0, 4);

  return (
    <div className="screen product-screen">
      <div className="product-hero">
        <img src={product.image} alt="" />
        <button className="glass-btn product-back" onClick={() => goBack("section/shop")} aria-label="Back">
          <Icon name="back" size={19} />
        </button>
        <span className={`product-label ${product.sponsored ? "sponsored" : "affiliate"}`}>
          {product.sponsored ? "Sponsored" : "Affiliate link"}
        </span>
      </div>
      <div className="product-detail">
        <span className="eyebrow">{product.brand} · {product.category}</span>
        <h1>{product.name}</h1>
        <div className="product-detail-row">
          <strong className="product-detail-price">${product.price}</strong>
          <Stars value={product.rating} />
        </div>

        <div className="disclosure inline">
          <Icon name="tag" size={15} />
          <p>
            {product.sponsored
              ? `Paid partnership with ${product.brand}. The creator was compensated and the label is shown on the video.`
              : `Affiliate link. The creator earns ${product.commission} if you buy through this link, at no extra cost to you.`}
          </p>
        </div>

        {video && (
          <button className="product-video" onClick={() => navigate(`recipe/${video.id}`)}>
            <img src={video.poster} alt="" />
            <span>
              <span className="eyebrow">See it in use</span>
              <strong>@{creator.handle}'s review</strong>
              <span className="muted small">{formatCount(video.views)} views · {formatCount(video.saves)} saves</span>
            </span>
            <Icon name="play" size={16} filled />
          </button>
        )}

        <ul className="product-points">
          <li><Icon name="check" size={15} /> Ships from the brand, returns handled by them</li>
          <li><Icon name="check" size={15} /> Creator-tested — tagged in the video above</li>
          <li><Icon name="check" size={15} /> Price checked 2 days ago</li>
        </ul>

        <button
          className="btn btn-primary btn-block"
          onClick={() => toast(`Opening ${product.brand} — checkout happens on their site`)}
        >
          View at {product.brand} <Icon name="arrow" size={16} />
        </button>
        <button className="btn btn-ghost btn-block" onClick={() => toast("Saved to your wishlist")}>
          <Icon name="bookmark" size={16} /> Save to wishlist
        </button>
        <p className="fine-print">
          TABLE does not process payments for shop items. Sponsored placements are reviewed and cannot be edited by
          brands.
        </p>

        <div className="section-title">
          <h3>More from the shop</h3>
        </div>
        <div className="h-scroll">
          {related.map((p) => (
            <button key={p.id} className="related-product" onClick={() => navigate(`shop/${p.id}`)}>
              <img src={p.image} alt="" />
              <strong>{p.name}</strong>
              <span className="muted small">${p.price}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CultureDetail({ id }: { id: string }) {
  const { toast } = useStore();
  const culture = cultures.find((c) => c.id === id);
  if (!culture) return null;
  const creator = creatorById(culture.creatorId);
  const cultureVideos = videos.filter((v) => v.cultureId === culture.id);
  const related = cultures.filter((c) => c.id !== culture.id && c.country === culture.country);

  return (
    <div className="screen culture-detail">
      <div className="culture-hero">
        <img src={culture.cover} alt="" />
        <div className="culture-shade" />
        <button className="glass-btn culture-back" onClick={() => goBack("section/culture")} aria-label="Back">
          <Icon name="back" size={19} />
        </button>
        <div className="culture-hero-text">
          <span className="eyebrow">
            {culture.country} · {culture.region}
          </span>
          <h1>{culture.name}</h1>
        </div>
      </div>
      <div className="detail-body">
        <p className="culture-blurb">{culture.blurb}</p>
        <div className="chip-row">
          {culture.dishes.map((d) => (
            <Chip key={d} tone="muted">
              {d}
            </Chip>
          ))}
        </div>

        <section className="card culture-spotlight">
          <span className="eyebrow">Creator spotlight</span>
          <div className="spotlight-row">
            <Avatar name={creator.name} color={creator.color} size={48} ring />
            <div>
              <span className="handle">
                @{creator.handle} {creator.verified && <Verified />}
              </span>
              <p className="muted small">{creator.bio}</p>
            </div>
          </div>
          <button className="btn btn-ghost btn-block" onClick={() => navigate(`creator/${creator.id}`)}>
            View profile
          </button>
        </section>

        <h3 className="section-label">Watch the tradition</h3>
        <div className="h-scroll culture-videos">
          {(cultureVideos.length ? cultureVideos : videos.slice(0, 3)).map((v) => (
            <button key={v.id} className="mini-video" onClick={() => navigate(`recipe/${v.id}`)}>
              <img src={v.poster} alt="" />
              <span className="mini-video-meta">
                <strong>{v.cuisine}</strong>
                <span className="muted small">@{creatorById(v.creatorId).handle}</span>
              </span>
            </button>
          ))}
        </div>

        {related.length > 0 && (
          <>
            <h3 className="section-label">More from {culture.country}</h3>
            <div className="culture-mini-list">
              {related.map((c) => (
                <button key={c.id} className="mini-spot" onClick={() => navigate(`culture/${c.id}`)}>
                  <img src={c.cover} alt="" />
                  <span>
                    <strong>{c.name}</strong>
                    <span className="muted small">{c.region}</span>
                  </span>
                  <Icon name="chevron" size={15} />
                </button>
              ))}
            </div>
          </>
        )}

        <button className="btn btn-primary btn-block" onClick={() => toast("Following this culture — new videos land in your feed")}>
          <Icon name="compass" size={16} /> Follow {culture.name}
        </button>
        <p className="fine-print">
          Context notes are reviewed with creators from this tradition. See something wrong?{" "}
          <button className="link-inline" onClick={() => toast("Correction request sent to editorial")}>
            Suggest a correction
          </button>
          .
        </p>
      </div>
    </div>
  );
}

