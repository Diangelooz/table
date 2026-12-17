import { useRef, useState } from "react";
import { creators } from "../data";
import { navigate } from "../router";
import { useStore, type AvatarKind, type ProfileLink } from "../store";
import { Avatar, Icon, ScreenHeader, Sheet } from "../ui";
import {
  MAX_AVATAR_VIDEO_SECONDS,
  uploadAvatarPhoto,
  uploadAvatarVideo,
  uploadBannerPhoto,
} from "../lib/media";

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
  const { profile, updateProfile, saveProfile, toast, userId } = useStore();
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
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  const nameLock = lockUntil(profile.displayNameUpdatedAt, 7);
  const handleLock = lockUntil(profile.usernameUpdatedAt, 30);
  const cleanHandle = username.replace(/^@/, "").trim().toLowerCase();
  const profileUrl = `https://table.app/@${cleanHandle || "yourname"}`;

  const copyLink = () => {
    navigator.clipboard?.writeText(profileUrl).catch(() => {});
    toast("Profile link copied");
  };

  const pickPhoto = async (file?: File) => {
    if (!file) return;

    setAvatarUploading(true);
    try {
      const media = await uploadAvatarPhoto(file, userId);
      setAvatarPoster(media.url);
      setAvatarKind(media.kind);
      setPicker(null);
      toast(media.remote ? "Profile photo updated" : "Photo updated in demo mode");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not upload that photo");
    } finally {
      setAvatarUploading(false);
      if (photoInput.current) photoInput.current.value = "";
    }
  };

  const pickVideo = async (file?: File) => {
    if (!file) return;

    setAvatarUploading(true);
    try {
      const media = await uploadAvatarVideo(file, userId);
      setAvatarPoster(media.url);
      setAvatarKind("video");
      setPicker(null);
      toast(
        media.remote
          ? "Profile video updated, MP4 plays everywhere"
          : "Video preview only, connect Supabase to upload"
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not upload that video");
    } finally {
      setAvatarUploading(false);
      if (videoInput.current) videoInput.current.value = "";
    }
  };

  const pickBanner = async (file?: File) => {
    if (!file) return;

    setBannerUploading(true);
    try {
      const media = await uploadBannerPhoto(file, userId);
      setBannerImage(media.url);
      setPicker(null);
      toast(media.remote ? "Banner photo updated" : "Banner updated in demo mode");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not upload that banner");
    } finally {
      setBannerUploading(false);
      if (bannerInput.current) bannerInput.current.value = "";
    }
  };

  const save = async () => {
    if (saving || avatarUploading || bannerUploading) return;

    if (!displayName.trim()) {
      toast("Display name can't be empty");
      return;
    }
    if (!/^[a-z0-9._]{3,24}$/.test(cleanHandle)) {
      toast("Usernames use 3–24 letters, numbers, dots or underscores");
      return;
    }
    if (cleanHandle !== profile.username && creators.some((creator) => creator.handle === cleanHandle)) {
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

    // The database stamps the rename cooldowns, so they are not part of the patch.
    const patch = {
      displayName: displayName.trim().slice(0, 30),
      username: cleanHandle,
      bio,
      pronouns: normalizePronouns(pronouns),
      links: cleanedLinks,
      avatarPoster,
      avatarKind,
      bannerColor,
      bannerImage,
    };

    setSaving(true);
    const result = await saveProfile(patch);
    setSaving(false);

    if (result.error) {
      toast(result.error);
      return;
    }

    // A remote save already applied the authoritative row; demo mode is local only.
    if (!result.applied) updateProfile(patch);
    toast("Profile updated");
    navigate("profile");
  };

  return (
    <div className="screen edit-profile">
      <input
        ref={photoInput}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        aria-label="Upload profile photo"
        onChange={(event) => void pickPhoto(event.target.files?.[0])}
      />
      <input
        ref={videoInput}
        className="sr-only"
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        aria-label="Upload profile video"
        onChange={(event) => void pickVideo(event.target.files?.[0])}
      />
      <input
        ref={bannerInput}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Upload banner photo"
        onChange={(event) => void pickBanner(event.target.files?.[0])}
      />

      <ScreenHeader
        title="Edit profile"
        onBack={() => navigate("profile")}
        right={
          <button
            className="btn btn-primary btn-sm"
            disabled={saving || avatarUploading || bannerUploading}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save"}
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
            <Avatar
              name={displayName || "Your name"}
              color="#ff7a1a"
              size={92}
              ring
              src={avatarPoster}
              kind={avatarKind}
            />
            {avatarKind !== "image" && (
              <span className="avatar-kind">{avatarKind === "gif" ? "GIF" : "VIDEO"}</span>
            )}
            {avatarUploading && (
              <span className="avatar-loading">
                <span className="spinner" />
              </span>
            )}
            <button className="avatar-edit-btn" onClick={() => setPicker("avatar")} aria-label="Change profile picture">
              <Icon name="camera" size={16} />
            </button>
          </div>
          <div className="edit-avatar-copy">
            <strong>Profile picture</strong>
            <span className="muted small">Photo, GIF or 3s video</span>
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
            {nameLock ? `Next change on ${formatDate(nameLock)}` : "Change every 7 days"}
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
            {handleLock ? `Next change on ${formatDate(handleLock)}` : "Change every 30 days"}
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
          <div className="color-row">
            {bannerColors.map((color) => (
              <button
                key={color}
                className={`swatch${bannerColor === color && !bannerImage ? " active" : ""}`}
                style={{ background: color }}
                onClick={() => {
                  setBannerColor(color);
                  setBannerImage(null);
                }}
                aria-label={`Use ${color} banner`}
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
          <p className="muted small">Max 5</p>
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

        <button
          className="btn btn-primary btn-block"
          disabled={saving || avatarUploading || bannerUploading}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save profile"}
        </button>
      </div>

      <Sheet
        open={picker !== null}
        onClose={() => setPicker(null)}
        title={picker === "banner" ? "Choose a banner image" : "Profile picture"}
        full
      >
        {picker === "avatar" && (
          <>
            <div className="picker-actions">
              <button
                className="btn btn-ghost btn-sm"
                disabled={avatarUploading}
                onClick={() => photoInput.current?.click()}
              >
                <Icon name="camera" size={15} /> Upload photo
              </button>
              <button
                className="btn btn-ghost btn-sm"
                disabled={avatarUploading}
                onClick={() => videoInput.current?.click()}
              >
                <Icon name="video" size={15} /> Upload 3-second video
              </button>
              {avatarPoster && (
                <button
                  className="btn btn-quiet btn-sm"
                  disabled={avatarUploading}
                  onClick={() => {
                    setAvatarPoster(null);
                    setAvatarKind("image");
                  }}
                >
                  Remove
                </button>
              )}
            </div>
            <div className="crop-note">
              <Icon name="camera" size={14} />
              <span>
                Photos are cropped square. Video must be {MAX_AVATAR_VIDEO_SECONDS} seconds or shorter.
              </span>
            </div>
            {avatarUploading && (
              <div className="upload-status">
                <span className="spinner" /> Uploading…
              </div>
            )}
          </>
        )}

        {picker === "banner" && (
          <>
            <div className="picker-actions">
              <button
                className="btn btn-ghost btn-sm"
                disabled={bannerUploading}
                onClick={() => bannerInput.current?.click()}
              >
                <Icon name="camera" size={15} /> Upload banner photo
              </button>
              {bannerImage && (
                <button
                  className="btn btn-quiet btn-sm"
                  disabled={bannerUploading}
                  onClick={() => setBannerImage(null)}
                >
                  Remove
                </button>
              )}
            </div>
            <div className="crop-note">
              <Icon name="camera" size={14} />
              <span>Banner photos are cropped to 1600 × 600.</span>
            </div>
            {bannerUploading && (
              <div className="upload-status">
                <span className="spinner" /> Uploading…
              </div>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
}
