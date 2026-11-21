import { useState } from "react";
import { products, recipes, spots } from "../data";
import { navigate } from "../router";
import { useStore } from "../store";
import type { Diet } from "../types";
import { Chip, Icon, ScreenHeader, Sheet } from "../ui";
import { LocationSheet } from "../sheets";

const posters = [
  "/media/noodles.jpg",
  "/media/kfc.jpg",
  "/media/ube.jpg",
  "/media/smashburger.jpg",
  "/media/tlayuda.jpg",
  "/media/birria.jpg",
  "/media/soulfood.jpg",
  "/media/knife.jpg",
];

const cuisines = ["Korean", "Chinese", "Mexican", "American", "Japanese", "Soul Food", "Filipino", "Technique"];
const dietOptions: Diet[] = ["Vegan", "Vegetarian", "Halal", "Gluten-free", "Dairy-free", "Nut-free"];
const hashtagIdeas = ["#homecooking", "#weeknightdinner", "#firstattempt", "#sponsored"];

type Picker = "media" | "recipe" | "spot" | "product" | "location" | null;

export default function Create() {
  const { location, publish, toast, myPosts } = useStore();
  const [poster, setPoster] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [cuisine, setCuisine] = useState("Korean");
  const [diets, setDiets] = useState<Diet[]>([]);
  const [price, setPrice] = useState<number | null>(null);
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [spotId, setSpotId] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [sponsored, setSponsored] = useState(false);
  const [brand, setBrand] = useState("");
  const [comments, setComments] = useState(true);
  const [duets, setDuets] = useState(true);
  const [picker, setPicker] = useState<Picker>(null);
  const [step, setStep] = useState<"edit" | "publish">("edit");

  const canPublish = Boolean(poster) && caption.trim().length > 3 && (!sponsored || brand.trim().length > 1);

  const doPublish = () => {
    if (!poster) return;
    publish({
      id: `mine-${Date.now()}`,
      poster,
      caption: caption.trim(),
      cuisine,
      diets,
      recipeId: recipeId ?? undefined,
      spotId: spotId ?? undefined,
      productId: productId ?? undefined,
      sponsored,
    });
    toast(sponsored ? "Posted with a Sponsored label" : "Posted to For You");
    setPoster(null);
    setCaption("");
    setRecipeId(null);
    setSpotId(null);
    setProductId(null);
    setSponsored(false);
    setBrand("");
    navigate("feed");
  };

  return (
    <div className="screen create-screen">
      <ScreenHeader
        title="New post"
        onBack={() => navigate("feed")}
        right={
          <button className="btn btn-primary btn-sm" disabled={!canPublish} onClick={doPublish}>
            Post
          </button>
        }
      />

      <div className="create-body">
        {!poster ? (
          <button className="upload-drop" onClick={() => setPicker("media")}>
            <span className="upload-icon">
              <Icon name="camera" size={28} />
            </span>
            <strong>Select a video</strong>
            <span className="muted small">9:16, up to 3 minutes. We'll auto-caption and pick a cover frame.</span>
            <span className="btn btn-primary btn-sm">Choose from library</span>
          </button>
        ) : (
          <div className="upload-preview">
            <img src={poster} alt="" />
            <div className="upload-preview-actions">
              <button className="glass-btn" onClick={() => setPicker("media")}>
                Replace
              </button>
              <button className="glass-btn" onClick={() => toast("Trim: 0:00 – 0:31 selected")}>
                <Icon name="clock" size={15} /> Trim
              </button>
            </div>
            <span className="upload-duration">0:31</span>
            <button className="upload-remove" onClick={() => setPoster(null)} aria-label="Remove video">
              <Icon name="close" size={14} />
            </button>
          </div>
        )}

        {step === "edit" ? (
          <>
            <label className="field">
              <span>Caption</span>
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value.slice(0, 220))}
                placeholder="What are you cooking, and what's the one thing worth knowing?"
                rows={4}
              />
              <span className="field-count">{caption.length}/220</span>
            </label>
            <div className="chip-row">
              {hashtagIdeas.map((h) => (
                <button
                  key={h}
                  className="chip"
                  onClick={() => setCaption((c) => `${c}${c.endsWith(" ") || c === "" ? "" : " "}${h} `)}
                >
                  {h}
                </button>
              ))}
            </div>

            <h4 className="section-label">Tags</h4>
            <div className="field-block">
              <span className="field-label">Cuisine</span>
              <div className="chip-row scroll">
                {cuisines.map((c) => (
                  <Chip key={c} active={cuisine === c} onClick={() => setCuisine(c)}>
                    {c}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="field-block">
              <span className="field-label">Diet tags</span>
              <div className="chip-row">
                {dietOptions.map((d) => (
                  <Chip
                    key={d}
                    active={diets.includes(d)}
                    onClick={() => setDiets((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))}
                  >
                    {d}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="field-block">
              <span className="field-label">Price per serving</span>
              <div className="chip-row">
                {[1, 2, 3].map((p) => (
                  <Chip key={p} active={price === p} onClick={() => setPrice(price === p ? null : p)}>
                    {"$".repeat(p)}
                  </Chip>
                ))}
              </div>
            </div>

            <h4 className="section-label">Attach</h4>
            <div className="attach-options">
              <button className="attach-option" onClick={() => setPicker("recipe")}>
                <span className="attach-option-icon">
                  <Icon name="book" size={19} />
                </span>
                <span>
                  <strong>Recipe card</strong>
                  <span className="muted small">{recipeId ? recipes.find((r) => r.id === recipeId)?.title : "Ingredients, steps, servings"}</span>
                </span>
                <Icon name={recipeId ? "check" : "chevron"} size={16} />
              </button>
              <button className="attach-option" onClick={() => setPicker("spot")}>
                <span className="attach-option-icon">
                  <Icon name="pin" size={19} />
                </span>
                <span>
                  <strong>Location</strong>
                  <span className="muted small">{spotId ? spots.find((s) => s.id === spotId)?.name : location.label}</span>
                </span>
                <Icon name={spotId ? "check" : "chevron"} size={16} />
              </button>
              <button className="attach-option" onClick={() => setPicker("product")}>
                <span className="attach-option-icon">
                  <Icon name="cart" size={19} />
                </span>
                <span>
                  <strong>Product link</strong>
                  <span className="muted small">{productId ? products.find((p) => p.id === productId)?.name : "Affiliate or sponsored"}</span>
                </span>
                <Icon name={productId ? "check" : "chevron"} size={16} />
              </button>
            </div>

            <h4 className="section-label">Disclosure &amp; permissions</h4>
            <label className="switch-row">
              <span>
                <strong>Paid partnership</strong>
                <span className="muted small">Adds a Sponsored label to the video</span>
              </span>
              <input type="checkbox" checked={sponsored} onChange={(e) => setSponsored(e.target.checked)} />
              <span className="switch" />
            </label>
            {sponsored && (
              <label className="field">
                <span>Brand name</span>
                <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Who paid for this?" />
              </label>
            )}
            <label className="switch-row">
              <span>
                <strong>Allow comments</strong>
              </span>
              <input type="checkbox" checked={comments} onChange={(e) => setComments(e.target.checked)} />
              <span className="switch" />
            </label>
            <label className="switch-row">
              <span>
                <strong>Allow duets &amp; stitches</strong>
                <span className="muted small">Others can reply with your footage</span>
              </span>
              <input type="checkbox" checked={duets} onChange={(e) => setDuets(e.target.checked)} />
              <span className="switch" />
            </label>

            <label className="check-row">
              <input type="checkbox" defaultChecked />
              <span className="small">
                I cooked this safely and hold rights to all footage and music. TABLE's food-safety rules apply.
              </span>
            </label>

            <button className="btn btn-primary btn-block" disabled={!canPublish} onClick={() => setStep("publish")}>
              Review post
            </button>
            {!canPublish && (
              <p className="fine-print center">
                {poster ? "Add a caption to continue." : "Select a video to continue."}
              </p>
            )}
          </>
        ) : (
          <div className="publish-review">
            <h3 className="section-label">Review</h3>
            <div className="review-post">
              <img src={poster ?? ""} alt="" />
              <div>
                <span className="small">@{`dara.cooks`}</span>
                <p>{caption}</p>
                <div className="chip-row">
                  <Chip>{cuisine}</Chip>
                  {diets.slice(0, 2).map((d) => (
                    <Chip key={d}>{d}</Chip>
                  ))}
                  {price && <Chip>{"$".repeat(price)}</Chip>}
                </div>
                {sponsored && <span className="sponsored-pill">Sponsored · {brand}</span>}
              </div>
            </div>
            <div className="review-facts">
              <div>
                <span className="label">Recipe</span>
                <strong>{recipeId ? "Attached" : "None"}</strong>
              </div>
              <div>
                <span className="label">Location</span>
                <strong>{spotId ? "Tagged" : location.label}</strong>
              </div>
              <div>
                <span className="label">Comments</span>
                <strong>{comments ? "On" : "Off"}</strong>
              </div>
              <div>
                <span className="label">Duets</span>
                <strong>{duets ? "Allowed" : "Off"}</strong>
              </div>
            </div>
            <button className="btn btn-primary btn-block" onClick={doPublish}>
              Post to For You
            </button>
            <button className="btn btn-ghost btn-block" onClick={() => setStep("edit")}>
              Back to edit
            </button>
            <p className="fine-print center">
              {myPosts.length + 1} post{myPosts.length === 0 ? "" : "s"} on your profile. New posts get a reach test to
              200 followers first.
            </p>
          </div>
        )}
      </div>

      <Sheet open={picker === "media"} onClose={() => setPicker(null)} title="Choose a video" full>
        <div className="media-picker">
          <p className="muted small">Recent clips from your library</p>
          <div className="media-grid">
            {posters.map((p) => (
              <button
                key={p}
                className={poster === p ? "active" : ""}
                onClick={() => {
                  setPoster(p);
                  setPicker(null);
                }}
              >
                <img src={p} alt="" />
                <span>0:{20 + Math.floor(Math.random() * 40)}</span>
              </button>
            ))}
          </div>
        </div>
      </Sheet>

      <Sheet open={picker === "recipe"} onClose={() => setPicker(null)} title="Attach a recipe" full>
        <div className="picker-list">
          {recipes.map((r) => (
            <button
              key={r.id}
              className={`picker-row${recipeId === r.id ? " active" : ""}`}
              onClick={() => {
                setRecipeId(r.id);
                setPicker(null);
              }}
            >
              <span className="picker-icon">
                <Icon name="book" size={17} />
              </span>
              <span>
                <strong>{r.title}</strong>
                <span className="muted small">
                  {r.servings} servings · {r.prepMin + r.cookMin} min · {r.difficulty}
                </span>
              </span>
              {recipeId === r.id && <Icon name="check" size={16} />}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={picker === "spot"} onClose={() => setPicker(null)} title="Tag a location" full>
        <button className="picker-row" onClick={() => setPicker("location")}>
          <span className="picker-icon">
            <Icon name="pin" size={17} />
          </span>
          <span>
            <strong>{location.label}</strong>
          </span>
          <Icon name="chevron" size={15} />
        </button>
        <div className="picker-list">
          {spots.map((s) => (
            <button
              key={s.id}
              className={`picker-row${spotId === s.id ? " active" : ""}`}
              onClick={() => {
                setSpotId(s.id);
                setPicker(null);
              }}
            >
              <img src={s.photo} alt="" className="picker-thumb" />
              <span>
                <strong>{s.name}</strong>
                <span className="muted small">
                  {s.cuisine} · {s.distanceKm} km
                </span>
              </span>
              {spotId === s.id && <Icon name="check" size={16} />}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={picker === "product"} onClose={() => setPicker(null)} title="Tag a product" full>
        <div className="picker-list">
          {products.map((p) => (
            <button
              key={p.id}
              className={`picker-row${productId === p.id ? " active" : ""}`}
              onClick={() => {
                setProductId(p.id);
                setPicker(null);
                if (p.sponsored) toast("This brand has a sponsored rate — disclosure will be added");
              }}
            >
              <img src={p.image} alt="" className="picker-thumb" />
              <span>
                <strong>{p.name}</strong>
                <span className="muted small">
                  {p.brand} · ${p.price} · {p.sponsored ? "Sponsored available" : p.commission}
                </span>
              </span>
              {productId === p.id && <Icon name="check" size={16} />}
            </button>
          ))}
        </div>
      </Sheet>

      <LocationSheet open={picker === "location"} onClose={() => setPicker(null)} />
    </div>
  );
}
