import { useEffect, useMemo, useState } from "react";
import { spots, spotById, videos, creatorById } from "../data";
import { goBack, navigate } from "../router";
import { useStore } from "../store";
import type { Spot } from "../types";
import { Avatar, Chip, Icon, Sheet, Stars } from "../ui";
import { priceLabel } from "../utils";
import { distanceLabel } from "../units";
import { LocationSheet } from "../sheets";

const cuisineFilters = ["Korean", "Chinese", "Mexican", "American", "Japanese", "Soul Food"];

const streets = [
  { top: 14, left: -6, width: 112, rotate: -3 },
  { top: 32, left: -6, width: 112, rotate: 0 },
  { top: 49, left: -6, width: 112, rotate: 1.5 },
  { top: 66, left: -6, width: 112, rotate: -1 },
  { top: 84, left: -6, width: 112, rotate: 0 },
  { top: -6, left: 18, width: 140, rotate: 88 },
  { top: -6, left: 44, width: 140, rotate: 92 },
  { top: -6, left: 72, width: 140, rotate: 87 },
];

export default function Spots({ focusId }: { focusId?: string }) {
  const { savedSpots, toggleSpot, location, setRadius, toast, prefs } = useStore();
  const distanceUnit = prefs.units.distance;
  const [view, setView] = useState<"map" | "list">("map");
  const [q, setQ] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [prices, setPrices] = useState<number[]>([]);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [maxKm, setMaxKm] = useState(location.radiusKm);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const [detail, setDetail] = useState<Spot | null>(null);
  const [pin, setPin] = useState<Spot | null>(null);

  useEffect(() => {
    if (focusId) {
      const s = spotById(focusId);
      if (s) {
        setDetail(s);
        setPin(s);
      }
    }
  }, [focusId]);

  const filtered = useMemo(() => {
    return spots
      .filter((s) => {
        if (openOnly && !s.openNow) return false;
        if (prices.length && !prices.includes(s.price)) return false;
        if (cuisines.length && !cuisines.some((c) => s.cuisine.startsWith(c))) return false;
        if (s.distanceKm > maxKm) return false;
        if (q.trim()) {
          const needle = q.toLowerCase();
          return (
            s.name.toLowerCase().includes(needle) ||
            s.cuisine.toLowerCase().includes(needle) ||
            s.dishes.some((d) => d.toLowerCase().includes(needle)) ||
            s.tags.some((t) => t.toLowerCase().includes(needle))
          );
        }
        return true;
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [openOnly, prices, cuisines, maxKm, q]);

  const activeFilterCount =
    (openOnly ? 1 : 0) + prices.length + cuisines.length + (maxKm !== location.radiusKm ? 1 : 0);

  return (
    <div className="screen spots-screen">
      <header className="spots-head">
        <div className="screen-head-row">
          <button className="icon-btn" onClick={() => goBack("feed")} aria-label="Back">
            <Icon name="back" size={20} />
          </button>
          <div className="spots-head-actions">
            <button className="icon-btn" onClick={() => setLocOpen(true)} aria-label="Change location">
              <Icon name="pin" size={19} />
            </button>
            <div className="view-toggle">
              <button className={view === "map" ? "active" : ""} onClick={() => setView("map")} aria-label="Map view">
                <Icon name="map" size={17} />
              </button>
              <button className={view === "list" ? "active" : ""} onClick={() => setView("list")} aria-label="List view">
                <Icon name="list" size={17} />
              </button>
            </div>
          </div>
        </div>
        <button className="spots-title-row" onClick={() => setLocOpen(true)}>
          <h1>Local Spots</h1>
          <span className="loc-line">
            <Icon name="pin" size={13} /> {location.label} · within {distanceLabel(maxKm, distanceUnit)}
          </span>
        </button>
        <label className="search">
          <Icon name="search" size={18} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Dish, cuisine, or place"
            aria-label="Search local spots"
          />
          {q && (
            <button className="search-clear" onClick={() => setQ("")} aria-label="Clear search">
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
        <div className="spots-filters">
          <button className={`chip${openOnly ? " chip-active" : ""}`} onClick={() => setOpenOnly((v) => !v)}>
            <span className="dot-open" /> Open now
          </button>
          <button
            className={`chip${prices.length ? " chip-active" : ""}`}
            onClick={() => setFiltersOpen(true)}
          >
            Price {prices.length ? prices.map((p) => "$".repeat(p)).join(" ") : ""}
          </button>
          <button
            className={`chip${cuisines.length ? " chip-active" : ""}`}
            onClick={() => setFiltersOpen(true)}
          >
            Cuisine {cuisines.length ? `· ${cuisines.length}` : ""}
          </button>
          <button className="chip" onClick={() => setFiltersOpen(true)}>
            <Icon name="filter" size={14} /> Filters {activeFilterCount > 0 && <b>{activeFilterCount}</b>}
          </button>
        </div>
      </header>

      <div className="spots-content">
        {view === "map" ? (
          <>
            <div className="map-wrap">
              <div className="map-canvas">
                <div className="map-water" />
                <div className="map-park">
                  <span>McCarren Park</span>
                </div>
                {streets.map((s, i) => (
                  <span
                    key={i}
                    className="map-street"
                    style={{ top: `${s.top}%`, left: `${s.left}%`, width: `${s.width}%`, transform: `rotate(${s.rotate}deg)` }}
                  />
                ))}
                <span className="map-avenue-label" style={{ top: "36%", left: "30%" }}>
                  BEDFORD AVE
                </span>
                <span className="map-avenue-label" style={{ top: "70%", left: "8%" }}>
                  GRAND ST
                </span>
                <span className="map-you" style={{ left: "47%", top: "52%" }}>
                  <i />
                </span>

                {filtered.map((s) => (
                  <button
                    key={s.id}
                    className={`map-pin${pin?.id === s.id ? " active" : ""}${savedSpots[s.id] ? " saved" : ""}`}
                    style={{ left: `${s.pos.x}%`, top: `${s.pos.y}%` }}
                    onClick={() => setPin(pin?.id === s.id ? null : s)}
                    aria-label={`${s.name}, rated ${s.rating}`}
                  >
                    <Icon name="star" size={10} filled /> {s.rating.toFixed(1)}
                  </button>
                ))}

                <div className="map-controls">
                  <button onClick={() => toast(`Zoom in, ${distanceLabel(0.5, distanceUnit)} grid`)} aria-label="Zoom in">
                    +
                  </button>
                  <button onClick={() => toast(`Zoom out, ${distanceLabel(10, distanceUnit)} grid`)} aria-label="Zoom out">
                    −
                  </button>
                  <button className="locate" onClick={() => toast("Centered on your location")} aria-label="My location">
                    <Icon name="pin" size={15} />
                  </button>
                </div>

                {pin && (
                  <div className="map-preview">
                    <button className="map-preview-close" onClick={() => setPin(null)} aria-label="Close preview">
                      <Icon name="close" size={14} />
                    </button>
                    <img src={pin.photo} alt="" />
                    <div className="map-preview-body">
                      <strong>{pin.name}</strong>
                      <span className="muted small">
                        {pin.cuisine} · {priceLabel(pin.price)} · {distanceLabel(pin.distanceKm, distanceUnit)}
                      </span>
                      <span className="map-preview-row">
                        <Stars value={pin.rating} count={pin.reviews} />
                        <span className={pin.openNow ? "open" : "closed"}>{pin.openNow ? "Open now" : "Closed"}</span>
                      </span>
                      <div className="map-preview-actions">
                        <button className="btn btn-primary btn-sm" onClick={() => setDetail(pin)}>
                          Details
                        </button>
                        <button
                          className={`btn btn-ghost btn-sm${savedSpots[pin.id] ? " on" : ""}`}
                          onClick={() => {
                            const willSave = !savedSpots[pin.id];
                            toggleSpot(pin.id);
                            toast(willSave ? "Saved to my list" : "Removed from your list");
                          }}
                        >
                          <Icon name="bookmark" size={15} filled={savedSpots[pin.id]} />
                          {savedSpots[pin.id] ? "Saved" : "Save"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <button className="map-search-area" onClick={() => toast(`Searching this area, ${filtered.length} spots`)}>
                  Search this area
                </button>
              </div>
            </div>

            <div className="spots-map-foot">
              <div className="spots-map-head">
                <h2>{filtered.length} spots near you</h2>
                <button className="text-btn" onClick={() => setView("list")}>
                  List view <Icon name="chevron" size={14} />
                </button>
              </div>
              <div className="h-scroll spot-cards">
                {filtered.map((s) => (
                  <SpotCard
                    key={s.id}
                    spot={s}
                    saved={Boolean(savedSpots[s.id])}
                    onOpen={() => setDetail(s)}
                    onSave={() => {
                      const willSave = !savedSpots[s.id];
                      toggleSpot(s.id);
                      toast(willSave ? "Saved to my list" : "Removed from your list");
                    }}
                  />
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="spots-list">
            <div className="spots-map-head">
              <h2>{filtered.length} spots near you</h2>
              <span className="muted small">Sorted by distance</span>
            </div>
            {filtered.length === 0 && (
              <div className="empty">
                <span className="empty-icon">
                  <Icon name="pin" size={24} />
                </span>
                <h3>No spots match</h3>
                <p>Widen the distance or clear a filter.</p>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    setOpenOnly(false);
                    setPrices([]);
                    setCuisines([]);
                    setMaxKm(location.radiusKm);
                    setQ("");
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
            {filtered.map((s) => (
              <button key={s.id} className="spot-row" onClick={() => setDetail(s)}>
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
                    <span className="muted small">{distanceLabel(s.distanceKm, distanceUnit)}</span>
                  </span>
                  <span className="spot-tags">
                    {s.tags.slice(0, 2).map((t) => (
                      <span key={t} className="micro-tag">
                        {t}
                      </span>
                    ))}
                  </span>
                </span>
                <span
                  className={`spot-save${savedSpots[s.id] ? " on" : ""}`}
                  role="button"
                  aria-label="Save spot"
                  onClick={(e) => {
                    e.stopPropagation();
                    const willSave = !savedSpots[s.id];
                    toggleSpot(s.id);
                    toast(willSave ? "Saved to my list" : "Removed from your list");
                  }}
                >
                  <Icon name="bookmark" size={18} filled={savedSpots[s.id]} />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <SpotDetail
        spot={detail}
        onClose={() => setDetail(null)}
        saved={Boolean(detail && savedSpots[detail.id])}
        onSave={() => {
          if (!detail) return;
          const willSave = !savedSpots[detail.id];
          toggleSpot(detail.id);
          toast(willSave ? "Saved to my list" : "Removed from your list");
        }}
      />

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filter spots" full>
        <div className="filters">
          <div className="filter-block">
            <div className="filter-label">
              <h4>Distance</h4>
              <span>{distanceLabel(maxKm, distanceUnit)}</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={maxKm}
              onChange={(e) => {
                setMaxKm(Number(e.target.value));
                setRadius(Number(e.target.value));
              }}
              className="range"
              aria-label="Maximum distance"
            />
            <div className="range-ends">
              <span>{distanceLabel(1, distanceUnit)}</span>
              <span>{distanceLabel(10, distanceUnit)}</span>
            </div>
          </div>

          <div className="filter-block">
            <div className="filter-label">
              <h4>Price</h4>
            </div>
            <div className="filter-row">
              {[1, 2, 3, 4].map((p) => (
                <button
                  key={p}
                  className={`price-pill${prices.includes(p) ? " active" : ""}`}
                  onClick={() => setPrices((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]))}
                >
                  {"$".repeat(p)}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-block">
            <div className="filter-label">
              <h4>Cuisine</h4>
            </div>
            <div className="filter-row wrap">
              {cuisineFilters.map((c) => (
                <button
                  key={c}
                  className={`chip${cuisines.includes(c) ? " chip-active" : ""}`}
                  onClick={() => setCuisines((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-block">
            <label className="switch-row">
              <span>
                <strong>Open now</strong>
              </span>
              <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
              <span className="switch" />
            </label>
          </div>

          <div className="filter-actions">
            <button
              className="btn btn-ghost"
              onClick={() => {
                setPrices([]);
                setCuisines([]);
                setOpenOnly(false);
                setMaxKm(location.radiusKm);
              }}
            >
              Reset
            </button>
            <button className="btn btn-primary" onClick={() => setFiltersOpen(false)}>
              Show {filtered.length} spots
            </button>
          </div>
        </div>
      </Sheet>

      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  );
}

function SpotCard({ spot, saved, onOpen, onSave }: { spot: Spot; saved: boolean; onOpen: () => void; onSave: () => void }) {
  const { prefs } = useStore();
  return (
    <div className="spot-card">
      <button className="spot-card-img" onClick={onOpen}>
        <img src={spot.photo} alt="" />
        <span className="spot-card-distance">{distanceLabel(spot.distanceKm, prefs.units.distance)}</span>
        <span className={`spot-card-open ${spot.openNow ? "open" : "closed"}`}>{spot.openNow ? "Open now" : "Closed"}</span>
      </button>
      <div className="spot-card-body">
        <button className="spot-card-title" onClick={onOpen}>
          <strong>{spot.name}</strong>
          <span className="muted small">
            {spot.type} · {spot.cuisine} · {priceLabel(spot.price)}
          </span>
        </button>
        <div className="spot-mini-row">
          <Stars value={spot.rating} count={spot.reviews} />
          <button className={`spot-save-btn${saved ? " on" : ""}`} onClick={onSave} aria-label="Save to my list">
            <Icon name="bookmark" size={16} filled={saved} />
            {saved ? "Saved" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SpotDetail({
  spot,
  onClose,
  saved,
  onSave,
}: {
  spot: Spot | null;
  onClose: () => void;
  saved: boolean;
  onSave: () => void;
}) {
  const { toast, following, toggleFollow, prefs } = useStore();
  if (!spot) return null;

  const spotVideos = videos.filter((v) => v.spotId === spot.id);
  const creator = spotVideos[0] ? creatorById(spotVideos[0].creatorId) : null;

  return (
    <Sheet open={Boolean(spot)} onClose={onClose} full>
      <div className="spot-detail">
        <div className="spot-detail-hero">
          <img src={spot.photo} alt="" />
          <div className="spot-detail-shade" />
          <button className="glass-btn spot-detail-close" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
          <div className="spot-detail-title">
            <span className="eyebrow">
              {spot.type} · {spot.cuisine}
            </span>
            <h2>{spot.name}</h2>
            <div className="spot-mini-row">
              <Stars value={spot.rating} count={spot.reviews} />
              <span>{priceLabel(spot.price)}</span>
              <span className={spot.openNow ? "open" : "closed"}>{spot.openNow ? "Open now" : "Closed"}</span>
              <span>{distanceLabel(spot.distanceKm, prefs.units.distance)}</span>
            </div>
          </div>
        </div>

        <div className="spot-detail-body">
          <div className="info-row">
            <Icon name="pin" size={17} />
            <div>
              <strong>{spot.address}</strong>
              <span className="muted small">
                Brooklyn, NY · {distanceLabel(spot.distanceKm, prefs.units.distance)} away
              </span>
            </div>
          </div>
          <div className="info-row">
            <Icon name="clock" size={17} />
            <div>
              <strong>{spot.openNow ? "Open now" : "Closed now"}</strong>
              <span className="muted small">{spot.hours}</span>
            </div>
          </div>

          <p className="spot-blurb">{spot.blurb}</p>

          <h4 className="section-label">Known for</h4>
          <div className="chip-row">
            {spot.dishes.map((d) => (
              <Chip key={d} tone="muted">
                {d}
              </Chip>
            ))}
          </div>

          <h4 className="section-label">Good to know</h4>
          <div className="chip-row">
            {spot.tags.map((t) => (
              <Chip key={t}>{t}</Chip>
            ))}
          </div>

          {spotVideos.length > 0 && (
            <>
              <h4 className="section-label">Videos shot here</h4>
              <div className="h-scroll spot-videos">
                {spotVideos.map((v) => (
                  <button key={v.id} className="spot-video" onClick={() => navigate(`recipe/${v.id}`)}>
                    <img src={v.poster} alt="" />
                    <span>
                      <Icon name="play" size={11} filled /> {v.views > 100000 ? `${Math.round(v.views / 1000)}K` : v.views}
                    </span>
                  </button>
                ))}
              </div>
              {creator && (
                <div className="spot-creator">
                  <Avatar name={creator.name} color={creator.color} size={32} />
                  <span className="small">
                    Featured by <strong>@{creator.handle}</strong>
                  </span>
                  <button
                    className={`follow-btn small${following[creator.id] ? " following" : ""}`}
                    onClick={() => toggleFollow(creator.id)}
                  >
                    {following[creator.id] ? "Following" : "Follow"}
                  </button>
                </div>
              )}
            </>
          )}

          <button className="report-link" onClick={() => toast("Report sent")}>
            <Icon name="flame" size={13} /> Report outdated hours or closed location
          </button>
        </div>

        <div className="spot-detail-actions">
          <button className={`btn ${saved ? "btn-ghost" : "btn-primary"}`} onClick={onSave}>
            <Icon name="bookmark" size={17} filled={saved} /> {saved ? "On your list" : "Save to my list"}
          </button>
          <button className="btn btn-ghost" onClick={() => toast(`Opening directions to ${spot.address}`)}>
            <Icon name="arrow" size={17} /> Directions
          </button>
        </div>
      </div>
    </Sheet>
  );
}
