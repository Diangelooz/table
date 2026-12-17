import { useEffect, useMemo, useRef, useState } from "react";
import { products, recipes, spots } from "../data";
import { navigate } from "../router";
import { cameraArmed } from "../lib/cameraIntent";
import { createPost } from "../lib/content";
import { uploadPostCover, uploadPostMedia } from "../lib/media";
import { useStore } from "../store";
import type { Diet } from "../types";
import { Chip, Icon, ScreenHeader, Sheet } from "../ui";
import { distanceLabel } from "../units";
import Recorder, { type CapturedMedia, type VoiceoverTake } from "./Recorder";
import { clearReviewDraft, loadReviewDraft, reviewDraftSummary, type ReviewDraftSummary } from "../lib/reviewDraft";
import { savedLabel } from "../editor/draft";

const cuisines = ["Korean", "Chinese", "Mexican", "American", "Japanese", "Soul Food", "Filipino", "Technique"];
const dietOptions: Diet[] = ["Vegan", "Vegetarian", "Halal", "Gluten-free", "Dairy-free", "Nut-free"];
const hashtagIdeas = ["#homecooking", "#weeknightdinner", "#firstattempt", "#sponsored"];

const clockLabel = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A duet opens the composer at #/create/<post id>. Seeded ids cannot be a
 * parent row, so only a real post id is passed on.
 */
function readParentPostId(): string | undefined {
  const path = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  const parts = path.split("/");
  const id = parts[0] === "create" ? parts[1] : undefined;
  return id && UUID_RE.test(id) ? id : undefined;
}

/** Dollars typed in the composer to integer cents, or null when empty. */
function toCents(value: string): number | null {
  const amount = Number.parseFloat(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

type Picker = "recipe" | "spot" | "product" | null;

interface PickedMedia {
  file: File;
  preview: string;
  kind: "video" | "image";
  /** Cover frame chosen in the camera review step, if any. */
  poster?: string;
  /** Recorded on the review screen, so the editor can add it as an overlay. */
  voiceover?: VoiceoverTake;
  /** The clip before the voice was mixed in, for the editor. */
  original?: { file: File; preview: string; poster?: string; durationSeconds: number };
}

export default function Create() {
  const { publish, saveDraft, toast, myPosts, signedIn, authConfigured, userId, profile, prefs } = useStore();
  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [caption, setCaption] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [diets, setDiets] = useState<Diet[]>([]);
  const [priceAmount, setPriceAmount] = useState("");
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [spotId, setSpotId] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [sponsored, setSponsored] = useState(false);
  const [brand, setBrand] = useState("");
  const [comments, setComments] = useState(true);
  const [duets, setDuets] = useState(true);
  const [picker, setPicker] = useState<Picker>(null);
  const [spotQuery, setSpotQuery] = useState("");
  const [step, setStep] = useState<"edit" | "publish">("edit");
  // The + button lands straight on the camera; the post details are the next screen.
  const [recorderOpen, setRecorderOpen] = useState(() => cameraArmed());
  const [mediaDuration, setMediaDuration] = useState<number | null>(null);
  // A clip kept from an earlier visit, with its voice take.
  const [reviewDraft, setReviewDraft] = useState<ReviewDraftSummary | null>(null);
  const [resumeSeed, setResumeSeed] = useState<CapturedMedia | null>(null);

  useEffect(() => {
    let alive = true;
    void reviewDraftSummary().then((summary) => {
      if (alive && summary) setReviewDraft(summary);
    });
    return () => {
      alive = false;
    };
  }, []);

  const canPublish = Boolean(media) && caption.trim().length > 3 && (!sponsored || brand.trim().length > 1);
  const live = authConfigured && signedIn && Boolean(userId);

  const selectedSpot = spots.find((spot) => spot.id === spotId) ?? null;
  const filteredSpots = useMemo(() => {
    const needle = spotQuery.trim().toLowerCase();
    if (!needle) return [...spots].sort((a, b) => a.distanceKm - b.distanceKm);
    return spots
      .filter(
        (spot) =>
          spot.name.toLowerCase().includes(needle) ||
          spot.cuisine.toLowerCase().includes(needle) ||
          spot.address.toLowerCase().includes(needle) ||
          spot.type.toLowerCase().includes(needle) ||
          spot.dishes.some((dish) => dish.toLowerCase().includes(needle))
      )
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [spotQuery]);

  // Reopening the editor from the composer needs a stable seed object. When a
  // voice was mixed in, the editor gets the un-mixed clip and the take, so the
  // voice stays editable there.
  const editorSeed = useMemo(
    () => {
      if (!media || media.kind !== "video") return null;
      const source = media.original;
      return {
        file: source?.file ?? media.file,
        preview: source?.preview ?? media.preview,
        poster: source?.poster ?? media.poster,
        kind: "video" as const,
        durationSeconds: mediaDuration ?? source?.durationSeconds ?? 0,
        voiceover: media.voiceover,
      };
    },
    [media, mediaDuration]
  );

  const resumeReview = async () => {
    const draft = await loadReviewDraft();
    if (!draft) {
      setReviewDraft(null);
      void clearReviewDraft();
      return;
    }
    setResumeSeed(draft);
    setMedia({
      file: draft.file,
      preview: draft.preview,
      kind: "video",
      poster: draft.poster,
      voiceover: draft.voiceover,
    });
    setMediaDuration(draft.durationSeconds || null);
    setReviewDraft(null);
    setStep("edit");
    setRecorderOpen(true);
  };

  const discardReview = () => {
    setReviewDraft(null);
    void clearReviewDraft();
  };

  const resetForm = () => {
    setMedia(null);
    setCaption("");
    setCuisine("");
    setSpotQuery("");
    setRecipeId(null);
    setSpotId(null);
    setProductId(null);
    setSponsored(false);
    setBrand("");
    setPriceAmount("");
    setComments(true);
    setDuets(true);
    setStep("edit");
  };

  const chooseFile = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("video/") && !file.type.startsWith("image/")) {
      toast("Choose a video or a photo.");
      return;
    }
    setMedia({
      file,
      preview: URL.createObjectURL(file),
      kind: file.type.startsWith("video/") ? "video" : "image",
    });
    setMediaDuration(null);
    setPicker(null);
  };

  const doPublish = async () => {
    if (!media || saving) return;

    // Everything the review screen showed is saved with the post.
    const product = products.find((p) => p.id === productId) ?? null;
    const priceCents = toCents(priceAmount);
    const parentPostId = readParentPostId();
    const productBrand = brand.trim() || product?.brand || null;

    // Demo mode (no project configured): the post stays in this browser.
    if (!live || !userId) {
      publish({
        id: `mine-${Date.now()}`,
        poster: media.poster ?? "/media/noodles.jpg",
        caption: caption.trim(),
        cuisine: cuisine.trim(),
        diets,
        locationLabel: selectedSpot?.name ?? "",
        recipeId: recipeId ?? undefined,
        spotId: spotId ?? undefined,
        productId: productId ?? undefined,
        sponsored,
      });
      toast(sponsored ? "Posted with a Sponsored label" : "Posted to For You");
      resetForm();
      navigate("feed");
      return;
    }

    setSaving(true);
    try {
      const uploaded = await uploadPostMedia(media.file, userId);
      let posterUrl = uploaded.posterUrl;
      if (media.poster) {
        try {
          posterUrl = (await uploadPostCover(media.poster, userId)) ?? posterUrl;
        } catch {
          // The generated frame still works as a cover if the chosen one fails.
        }
      }
      const { post, error } = await createPost({
        authorId: userId,
        caption: caption.trim(),
        cuisine: cuisine.trim(),
        diets,
        posterUrl: posterUrl || null,
        mediaUrl: uploaded.mediaUrl,
        mediaKind: uploaded.mediaKind,
        durationSeconds: uploaded.durationSeconds,
        locationLabel: selectedSpot?.name ?? "",
        visibility: "public",
        recipeId: recipeId ?? null,
        productId: productId ?? null,
        productBrand,
        priceCents,
        sponsored,
        commentsOff: !comments,
        duetsOff: !duets,
        // Seeded spots carry a map position, not coordinates.
        lat: null,
        lng: null,
        parentPostId: parentPostId ?? null,
      });

      if (error || !post) {
        toast(error ?? "The post could not be saved.");
        return;
      }

      toast("Posted to For You");
      resetForm();
      navigate("feed");
    } catch (err) {
      toast(err instanceof Error ? err.message : "The upload failed.");
    } finally {
      setSaving(false);
    }
  };

  // Drafts stay on this device: nothing is uploaded until the creator posts.
  const saveToDrafts = () => {
    if (!media) return;
    saveDraft({
      id: `draft-${Date.now()}`,
      poster: media.poster ?? media.preview,
      caption: caption.trim(),
      cuisine,
      createdAt: Date.now(),
    });
    toast("Saved to drafts");
    resetForm();
    navigate("profile");
  };

  return (
    <div className="screen create-screen">
      <ScreenHeader
        title="New post"
        onBack={() => {
          if (step === "edit" && media && media.kind === "video") {
            setRecorderOpen(true);
            return;
          }
          navigate("feed");
        }}
        right={
          <button className="btn btn-primary btn-sm" disabled={!canPublish || saving} onClick={doPublish}>
            {saving ? "Posting…" : "Post"}
          </button>
        }
      />

      <div className="create-body">
        <input
          ref={fileInput}
          type="file"
          accept="video/*,image/*"
          hidden
          onChange={(e) => {
            chooseFile(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />

        {reviewDraft && !media && (
          <div className="rd-card">
            <span className="rd-card-icon">
              <Icon name="mic" size={16} />
            </span>
            <span className="rd-card-copy">
              <strong>Unfinished clip</strong>
              <small>
                {clockLabel(reviewDraft.duration)} · {savedLabel(reviewDraft.savedAt)}
              </small>
            </span>
            <button className="btn btn-primary btn-sm" onClick={() => void resumeReview()}>
              Resume
            </button>
            <button className="rd-card-discard" onClick={discardReview}>
              Discard
            </button>
          </div>
        )}

        {!media ? (
          <div className="upload-drop">
            <span className="upload-icon">
              <Icon name="camera" size={28} />
            </span>
            <strong>Film your dish</strong>
            <button className="btn btn-primary btn-sm" onClick={() => setRecorderOpen(true)}>
              Open camera
            </button>
            <button className="upload-library" onClick={() => fileInput.current?.click()}>
              Choose from library
            </button>
          </div>
        ) : (
          <div className="upload-preview">
            {media.kind === "video" ? (
              <video
                src={media.preview}
                muted
                loop
                playsInline
                autoPlay
                onLoadedMetadata={(e) => {
                  const length = e.currentTarget.duration;
                  // Clips recorded in the browser report Infinity until seeked,
                  // so keep the duration measured when the clip was picked.
                  if (Number.isFinite(length) && length > 0) setMediaDuration(length);
                }}
              />
            ) : (
              <img src={media.poster ?? media.preview} alt="" />
            )}
            <div className="upload-preview-actions">
              <button className="glass-btn" onClick={() => setRecorderOpen(true)}>
                Refilm
              </button>
              <button className="glass-btn" onClick={() => fileInput.current?.click()}>
                Replace
              </button>
            </div>
            {media.kind === "video" && mediaDuration != null && (
              <span className="upload-duration">{clockLabel(mediaDuration)}</span>
            )}
            <button className="upload-remove" onClick={() => setMedia(null)} aria-label="Remove media">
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
                placeholder="What are you cooking?"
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
              <label className="field">
                <span>Cuisine (optional)</span>
                <input
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value.slice(0, 30))}
                  placeholder="Korean, soul food, baking…"
                  list="cuisine-ideas"
                />
                <datalist id="cuisine-ideas">
                  {cuisines.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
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
            <label className="field">
              <span>Price per serving ($)</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="12.50"
                value={priceAmount}
                onChange={(event) => setPriceAmount(event.target.value)}
                aria-label="Price per serving in dollars"
              />
            </label>

            <h4 className="section-label">Attach</h4>
            <div className="attach-options">
              <button className="attach-option" onClick={() => setPicker("recipe")}>
                <span className="attach-option-icon">
                  <Icon name="book" size={19} />
                </span>
                <span>
                  <strong>Recipe card</strong>
                </span>
                <Icon name={recipeId ? "check" : "chevron"} size={16} />
              </button>
              <button className="attach-option" onClick={() => setPicker("spot")}>
                <span className="attach-option-icon">
                  <Icon name="pin" size={19} />
                </span>
                <span>
                  <strong>Location</strong>
                </span>
                <Icon name={spotId ? "check" : "chevron"} size={16} />
              </button>
              <button className="attach-option" onClick={() => setPicker("product")}>
                <span className="attach-option-icon">
                  <Icon name="cart" size={19} />
                </span>
                <span>
                  <strong>Product link</strong>
                </span>
                <Icon name={productId ? "check" : "chevron"} size={16} />
              </button>
            </div>

            <h4 className="section-label">Disclosure &amp; permissions</h4>
            <label className="switch-row">
              <span>
                <strong>Paid partnership</strong>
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
                {media ? "Add a caption to continue." : "Add a video or photo."}
              </p>
            )}
          </>
        ) : (
          <div className="publish-review">
            <h3 className="section-label">Review</h3>
            <div className="review-post">
              {media && media.kind === "video" ? (
                <video src={media.preview} muted loop playsInline autoPlay />
              ) : (
                <img src={media?.preview ?? ""} alt="" />
              )}
              <div>
                <span className="small">@{profile.username || "you"}</span>
                <p>{caption}</p>
                <div className="chip-row">
                  {cuisine.trim() && <Chip>{cuisine.trim()}</Chip>}
                  {diets.slice(0, 2).map((d) => (
                    <Chip key={d}>{d}</Chip>
                  ))}
                  {priceAmount && <Chip>${priceAmount}</Chip>}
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
                <strong>{selectedSpot ? selectedSpot.name : "None"}</strong>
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
            <button className="btn btn-primary btn-block" onClick={doPublish} disabled={saving}>
              {saving ? "Uploading…" : "Post to For You"}
            </button>
            <button className="btn btn-ghost btn-block" onClick={saveToDrafts} disabled={saving || !media}>
              Save to drafts
            </button>
            <button className="btn btn-ghost btn-block" onClick={() => setStep("edit")}>
              Back to edit
            </button>
            <p className="fine-print center">
              {myPosts.length + 1} post{myPosts.length === 0 ? "" : "s"} · reach test to 200 followers.
            </p>
          </div>
        )}
      </div>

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

      <Sheet open={picker === "spot"} onClose={() => setPicker(null)} title="Add location" full>
        <label className="search picker-search">
          <Icon name="search" size={17} />
          <input
            value={spotQuery}
            onChange={(e) => setSpotQuery(e.target.value)}
            placeholder="Search restaurants and food spots"
            aria-label="Search food spots"
          />
          {spotQuery && (
            <button className="search-clear" onClick={() => setSpotQuery("")} aria-label="Clear search">
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
        <button
          className={`picker-row${spotId === null ? " active" : ""}`}
          onClick={() => {
            setSpotId(null);
            setPicker(null);
          }}
        >
          <span className="picker-icon">
            <Icon name="close" size={17} />
          </span>
          <span>
            <strong>No location</strong>
            <span className="muted small">Post without a place tag</span>
          </span>
          {spotId === null && <Icon name="check" size={16} />}
        </button>
        <div className="picker-list">
          {filteredSpots.map((s) => (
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
                <span className="muted small">{s.address}</span>
                <span className="muted small">
                  {s.cuisine} · {distanceLabel(s.distanceKm, prefs.units.distance)} away
                </span>
              </span>
              {spotId === s.id && <Icon name="check" size={16} />}
            </button>
          ))}
        </div>
        {filteredSpots.length === 0 && (
          <p className="muted small center picker-empty">No food spots match “{spotQuery.trim()}”.</p>
        )}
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
                if (p.sponsored) toast("Sponsored rate applied");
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

      <Recorder
        open={recorderOpen}
        initial={editorSeed}
        resume={resumeSeed}
        onClose={() => {
          setRecorderOpen(false);
          setResumeSeed(null);
          // Nothing filmed yet: leave the composer entirely instead of
          // revealing an empty "New post" form behind the camera.
          if (!media && !caption.trim()) {
            resetForm();
            navigate("feed");
          }
        }}
        onPickLibrary={() => {
          setRecorderOpen(false);
          fileInput.current?.click();
        }}
        onUse={(picked) => {
          setMedia({
            file: picked.file,
            preview: picked.preview,
            kind: picked.kind,
            poster: picked.poster,
            voiceover: picked.voiceover,
            original: picked.original,
          });
          setMediaDuration(picked.durationSeconds || null);
          setResumeSeed(null);
          setReviewDraft(null);
          void clearReviewDraft();
          setRecorderOpen(false);
        }}
      />
    </div>
  );
}
