import { useState } from "react";
import { creators } from "../data";
import { navigate } from "../router";
import { useStore, type AvatarKind, type ProfileLink } from "../store";
import { Avatar, Icon, ScreenHeader, Sheet } from "../ui";

const photoLibrary = [
  "/media/kfc.jpg",
  "/media/birria.jpg",
  "/media/tlayuda.jpg",
  "/media/ube.jpg",
  "/media/soulfood.jpg",
  "/media/noodles.jpg",
  "/media/smashburger.jpg",
  "/media/ramen.jpg",
];

const videoLibrary: { src: string; kind: AvatarKind; length: string }[] = [
  { src: "/media/ube.jpg", kind: "gif", length: "GIF" },
  { src: "/media/truck.jpg", kind: "video", length: "VIDEO" },
  { src: "/media/knife.jpg", kind: "video", length: "VIDEO" },
  { src: "/media/birria.jpg", kind: "gif", length: "GIF" },
  { src: "/media/soulfood.jpg", kind: "video", length: "VIDEO" },
  { src: "/media/noodles.jpg", kind: "gif", length: "GIF" },
];

const bannerColors = [
  "#ff7a1a",
  "#ffb703",
  "#2ec4b6",
  "#3a86ff",
  "#8338ec",
  "#ff006e",
  "#1e2a38",
  "#ffc46b",
];

const DAY = 86_400_000;

function lockUntil(timestamp: number | null, days: number): number | null {
  if (!timestamp) return null;
  const until = timestamp + days * DAY;
  return until > Date.now() ? until : null;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function normalizePronouns(value: string): string {
  return value
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 4)
    .join("/");
}

export default function EditProfile() {
  const { profile, updateProfile, toast } = useStore();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [pronouns, setPronouns] = useState(profile.pronouns);
  const [links, setLinks] = useState<ProfileLink[]>(profile.links);
  const [avatarPoster, setAvatarPoster] = useState(profile.avatarPoster);
  const [avatarKind, setAvatarKind] = useState<AvatarKind>(profile.avatarKind);
  const [bannerColor, setBannerColor] = useState(profile.bannerColor);
  const [bannerImage, setBannerImage] = useState(profile.bannerImage);
  const [picker, setPicker] = useState<"avatar" | "banner" | null>(null);
  const [mediaTab, setMediaTab] = useState<"photo" | "video">("photo");

  const nameLock = lockUntil(profile.displayNameUpdatedAt, 7);
  const handleLock = lockUntil(profile.usernameUpdatedAt, 30);
  const cleanHandle = username.replace(/^@/, "").trim().toLowerCase();
  const profileUrl = `https://table.app/@${cleanHandle || "yourname"}`;

  const copyLink = () => {
    navigator.clipboard?.writeText(profileUrl).catch(() => {});
    toast("Profile link copied");
  };

  const save = () => {
    if (!displayName.trim()) {
      toast("Display name can't be empty");
      return;
    }
    if (!/^[a-z0-9._]{3,24}$/.test(cleanHandle)) {
      toast("Usernames use 3–24 letters, numbers, dots or underscores");
      return;
    }
    if (cleanHandle !== profile.username && creators.some((c) => c.handle === cleanHandle)) {
      toast("That username is already taken");
      return;
    }
    if (bio.length > 200) {
      toast("Bio is limited to 200 characters");
      return;
    }
    const cleanedLinks: ProfileLink[] = [];
    for (const link of links) {
      if (!link.label.trim() && !link.url.trim()) continue;
      if (!link.label.trim() || !link.url.trim()) {
        toast("Every link needs a label and a URL");
        return;
      }
      if (!/^https?:\/\/.+\..+/.test(link.url.trim())) {
        toast("Links must start with http:// or https://");
        return;
      }
      cleanedLinks.push({ ...link, label: link.label.trim(), url: link.url.trim() });
    }
    const finalPronouns = normalizePronouns(pronouns);

    updateProfile({
      displayName: displayName.trim().slice(0, 30),
      username: cleanHandle,
      bio,
      pronouns: finalPronouns,
      links: cleanedLinks,
      avatarPoster,
      avatarKind,
      bannerColor,
      bannerImage,
    });
    toast("Profile updated");
    navigate("profile");
  };

  return (
    <div className="screen edit-profile">
      <ScreenHeader
        title="Edit profile"
        onBack={() => navigate("profile")}
        right={
          <button className="btn btn-primary btn-sm" onClick={save}>
            Save
          </button>
        }
      />

      <div className="edit-body">
        <div
          className="edit-banner"
          style={bannerImage ? undefined : { background: `linear-gradient(155deg, ${bannerColor}, #131317 80%)` }}
        >
          {bannerImage && <img src={bannerImage} alt="" />}
          <span className="eyebrow">Profile banner</span>
          <button className="banner-edit-btn" onClick={() => setPicker("banner")}>
            <Icon name="camera" size={14} /> Change banner
          </button>
        </div>

        <div className="edit-avatar-block">
          <div className="edit-avatar">
            <Avatar name={displayName || "Your name"} color="#ff7a1a" size={92} ring src={avatarPoster} />
            {avatarKind !== "image" && (
              <span className="avatar-kind">{avatarKind === "gif" ? "GIF" : "VIDEO"}</span>
            )}
            <button className="avatar-edit-btn" onClick={() => setPicker("avatar")} aria-label="Change profile picture">
              <Icon name="camera" size={16} />
            </button>
          </div>
          <div className="edit-avatar-copy">
            <strong>Profile picture</strong>
            <span className="muted small">Photo, video or GIF</span>
            <div className="edit-avatar-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => setPicker("avatar")}>
                Change
              </button>
              {avatarPoster && (
                <button
                  className="btn btn-quiet btn-sm"
                  onClick={() => {
                    setAvatarPoster(null);
                    setAvatarKind("image");
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <label className="field">
          <span>Display name</span>
          <input
            value={displayName}
            maxLength={30}
            disabled={Boolean(nameLock)}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <span className="cooldown-note">
            {nameLock
              ? `You can change this again on ${formatDate(nameLock)}`
              : "Display name can be changed every 7 days"}
          </span>
        </label>

        <label className="field">
          <span>Username</span>
          <input
            value={username}
            disabled={Boolean(handleLock)}
            onChange={(e) => setUsername(e.target.value.replace(/\s/g, "").toLowerCase())}
            placeholder="yourname"
          />
          <span className="cooldown-note">
            {handleLock
              ? `You can change this again on ${formatDate(handleLock)}`
              : "Username can be changed every 30 days"}
          </span>
        </label>

        <div className="profile-link-preview">
          <span className="link-preview-text">{profileUrl}</span>
          <button className="btn btn-ghost btn-sm" onClick={copyLink}>
            <Icon name="arrow" size={14} /> Copy link
          </button>
        </div>

        <label className="field">
          <span>Bio</span>
          <textarea
            value={bio}
            maxLength={200}
            rows={4}
            onChange={(e) => setBio(e.target.value.slice(0, 200))}
          />
          <span className="field-count">{bio.length}/200</span>
        </label>

        <label className="field">
          <span>Pronouns</span>
          <input
            value={pronouns}
            maxLength={32}
            placeholder="she/her"
            onChange={(e) => setPronouns(e.target.value)}
            onBlur={() => setPronouns(normalizePronouns(pronouns))}
          />
        </label>

        <div className="field-block banner-controls">
          <span className="field-label">Banner style</span>
          <p className="muted small">Pick a color or upload a banner image</p>
          <div className="color-row">
            {bannerColors.map((c) => (
              <button
                key={c}
                className={`swatch${bannerColor === c && !bannerImage ? " active" : ""}`}
                style={{ background: c }}
                onClick={() => {
                  setBannerColor(c);
                  setBannerImage(null);
                }}
                aria-label={`Use ${c} banner`}
              />
            ))}
            <label className="swatch custom" title="Pick a custom color">
              <input type="color" value={bannerColor} onChange={(e) => setBannerColor(e.target.value)} />
              <Icon name="plus" size={14} />
            </label>
          </div>
          <div className="banner-actions">
            <button className="btn btn-ghost btn-sm" onClick={() => setPicker("banner")}>
              <Icon name="camera" size={14} /> Upload banner image
            </button>
            {bannerImage && (
              <button className="btn btn-quiet btn-sm" onClick={() => setBannerImage(null)}>
                Use color only
              </button>
            )}
          </div>
        </div>

        <div className="field-block">
          <span className="field-label">Links</span>
          <p className="muted small">Add up to 5</p>
          <div className="link-list">
            {links.map((link) => (
              <div className="link-edit" key={link.id}>
                <div className="link-edit-top">
                  <input
                    value={link.label}
                    placeholder="Label (e.g. Newsletter)"
                    maxLength={24}
                    onChange={(e) =>
                      setLinks((prev) => prev.map((l) => (l.id === link.id ? { ...l, label: e.target.value } : l)))
                    }
                  />
                  <button
                    className="icon-btn"
                    aria-label="Remove link"
                    onClick={() => setLinks((prev) => prev.filter((l) => l.id !== link.id))}
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
                <input
                  value={link.url}
                  placeholder="https://"
                  onChange={(e) =>
                    setLinks((prev) => prev.map((l) => (l.id === link.id ? { ...l, url: e.target.value } : l)))
                  }
                />
              </div>
            ))}
          </div>
          {links.length < 5 && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() =>
                setLinks((prev) => [...prev, { id: `link-${Date.now()}`, label: "", url: "" }])
              }
            >
              <Icon name="plus" size={14} /> Add link
            </button>
          )}
        </div>

        <button className="btn btn-primary btn-block" onClick={save}>
          Save profile
        </button>
      </div>

      <Sheet
        open={picker !== null}
        onClose={() => setPicker(null)}
        title={picker === "banner" ? "Choose a banner image" : "Profile picture"}
        full
      >
        {picker === "avatar" && (
          <div className="segmented full">
            <button className={mediaTab === "photo" ? "active" : ""} onClick={() => setMediaTab("photo")}>
              Photo
            </button>
            <button className={mediaTab === "video" ? "active" : ""} onClick={() => setMediaTab("video")}>
              Video &amp; GIF
            </button>
          </div>
        )}

        {picker === "avatar" && (
          <div className="picker-actions">
            <button className="btn btn-ghost btn-sm" onClick={() => toast("Camera opened — photos or video")}>
              <Icon name="camera" size={15} /> Take photo or video
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => toast("File picker opened — images, GIF, or a short clip")}>
              <Icon name="plus" size={15} /> Upload file
            </button>
          </div>
        )}

        {picker === "banner" && (
          <div className="picker-actions">
            <button className="btn btn-ghost btn-sm" onClick={() => toast("Library opened — images only for banners")}>
              <Icon name="plus" size={15} /> Choose from library
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => toast("Banner uploaded")}>
              <Icon name="camera" size={15} /> Upload banner
            </button>
          </div>
        )}

        {picker === "avatar" ? (
          mediaTab === "photo" ? (
            <div className="media-grid">
              {photoLibrary.map((src) => (
                <button
                  key={src}
                  className={avatarPoster === src && avatarKind === "image" ? "active" : ""}
                  onClick={() => {
                    setAvatarPoster(src);
                    setAvatarKind("image");
                    setPicker(null);
                    toast("Profile photo updated");
                  }}
                >
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="crop-note">
                <Icon name="camera" size={14} />
                <span>Video can be up to 3 seconds long</span>
              </div>
              <div className="media-grid">
                {videoLibrary.map((item) => (
                  <button
                    key={item.src + item.kind}
                    className={avatarPoster === item.src && avatarKind === item.kind ? "active" : ""}
                    onClick={() => {
                      setAvatarPoster(item.src);
                      setAvatarKind(item.kind);
                      setPicker(null);
                      toast(item.kind === "gif" ? "GIF profile picture set" : "Profile video set");
                    }}
                  >
                    <img src={item.src} alt="" />
                    <span>{item.length}</span>
                  </button>
                ))}
              </div>
            </>
          )
        ) : (
          <div className="media-grid">
            {photoLibrary.map((src) => (
              <button
                key={src}
                className={bannerImage === src ? "active" : ""}
                onClick={() => {
                  setBannerImage(src);
                  setPicker(null);
                  toast("Banner image updated");
                }}
              >
                <img src={src} alt="" />
              </button>
            ))}
          </div>
        )}

      </Sheet>
    </div>
  );
}
