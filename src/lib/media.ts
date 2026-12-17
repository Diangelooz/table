import type { AvatarKind } from "../store";
import { supabase } from "./supabase";

export const MAX_AVATAR_VIDEO_SECONDS = 3;
export const MAX_AVATAR_IMAGE_MB = 12;
export const MAX_AVATAR_VIDEO_MB = 20;

const MAX_IMAGE_BYTES = MAX_AVATAR_IMAGE_MB * 1024 * 1024;
const MAX_VIDEO_BYTES = MAX_AVATAR_VIDEO_MB * 1024 * 1024;
const MAX_GIF_BYTES = 4 * 1024 * 1024;

export interface UploadedAvatar {
  url: string;
  kind: AvatarKind;
  remote: boolean;
}

export interface UploadedBanner {
  url: string;
  remote: boolean;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("That file could not be read."));
    reader.readAsDataURL(blob);
  });
}

async function loadImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    return createImageBitmap(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("That image could not be opened."));
      image.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function compressImage(file: File, width: number, height: number, quality: number): Promise<Blob> {
  const image = await loadImage(file);
  const sourceWidth = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const sourceHeight = image instanceof HTMLImageElement ? image.naturalHeight : image.height;

  if (!sourceWidth || !sourceHeight) {
    throw new Error("That image could not be decoded.");
  }

  const sourceAspect = sourceWidth / sourceHeight;
  const targetAspect = width / height;
  let sx = 0;
  let sy = 0;
  let sw = sourceWidth;
  let sh = sourceHeight;

  if (sourceAspect > targetAspect) {
    sw = sourceHeight * targetAspect;
    sx = (sourceWidth - sw) / 2;
  } else {
    sh = sourceWidth / targetAspect;
    sy = (sourceHeight - sh) / 2;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Images are not supported in this browser.");

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);

  if (!(image instanceof HTMLImageElement)) image.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("That image could not be compressed."));
      },
      "image/jpeg",
      quality
    );
  });
}

function inspectVideo(file: File): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;

    const cleanup = () => URL.revokeObjectURL(objectUrl);
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ duration: video.duration, width: video.videoWidth, height: video.videoHeight });
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("That video could not be read."));
    };

    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration)) finish();
      else video.currentTime = 1e7;
    };
    video.ontimeupdate = () => {
      if (Number.isFinite(video.duration)) finish();
    };
    video.onerror = fail;
    video.src = objectUrl;
  });
}

/** Turns the raw storage failure into the SQL file that fixes it. */
function uploadError(message: string, bucket: "avatars" | "posts"): string {
  if (/bucket not found|row-level security|permission denied/i.test(message)) {
    return bucket === "posts"
      ? "Run the 0002_posts migration, then try again."
      : "Run the 0001_profiles migration, then try again.";
  }
  return message;
}

/** 1s, 2s, 4s after the first try, so four tries in total. */
const RETRY_DELAYS = [1000, 2000, 4000];
const MAX_TRIES = RETRY_DELAYS.length + 1;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface UploadErrorLike {
  message: string;
  status?: number;
  statusCode?: string;
}

/** Network trouble, timeouts and server errors are worth a second try. */
function retryable(error: UploadErrorLike): boolean {
  const status = typeof error.status === "number" ? error.status : 0;
  if (status === 408 || status === 429 || status >= 500) return true;
  if (status >= 400) return false;
  return /failed to fetch|network|networkerror|load failed|timeout|timed out/i.test(
    error.message
  );
}

function friendlyUploadError(message: string, bucket: "avatars" | "posts"): string {
  if (/bucket not found|row-level security|permission denied/i.test(message)) {
    return uploadError(message, bucket);
  }
  if (/failed to fetch|network|networkerror|load failed|network request failed/i.test(message)) {
    return "Connection lost. Check your network and try again.";
  }
  if (/timeout|timed out/i.test(message)) {
    return "The upload took too long. Check your network and try again.";
  }
  if (/quota|storage.*full|exceeded the maximum/i.test(message)) {
    return "Storage is full. Try again later.";
  }
  return message;
}

/** One upload with retries. Returns an error message, or null on success. */
async function uploadObject(
  bucket: "avatars" | "posts",
  path: string,
  body: Blob | File,
  options: { contentType: string; cacheControl: string }
): Promise<string | null> {
  if (!supabase) return "Sign in to upload.";

  let last = "";
  for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
    const { error } = await supabase.storage.from(bucket).upload(path, body, options);
    if (!error) return null;

    last = error.message;
    if (!retryable(error as UploadErrorLike) || attempt === MAX_TRIES - 1) break;
    await sleep(RETRY_DELAYS[attempt]);
  }

  return friendlyUploadError(last, bucket);
}

function publicUrl(path: string): string {
  if (!supabase) return "";
  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`;
}

export async function uploadAvatarPhoto(file: File, userId: string | null): Promise<UploadedAvatar> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a photo file.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error(`Photo must be under ${MAX_AVATAR_IMAGE_MB} MB.`);

  const isGif = file.type === "image/gif";
  if (isGif && file.size > MAX_GIF_BYTES) throw new Error("GIF must be under 4 MB.");

  const blob = isGif ? file : await compressImage(file, 512, 512, 0.86);
  const extension = isGif ? "gif" : "jpg";
  const kind: AvatarKind = isGif ? "gif" : "image";

  if (!supabase || !userId) {
    return { url: await blobToDataUrl(blob), kind, remote: false };
  }

  const path = `${userId}/avatar-${Date.now()}.${extension}`;
  const failed = await uploadObject("avatars", path, blob, {
    contentType: isGif ? "image/gif" : "image/jpeg",
    cacheControl: "31536000",
  });
  if (failed) throw new Error(failed);

  return { url: publicUrl(path), kind, remote: true };
}

export async function uploadAvatarVideo(file: File, userId: string | null): Promise<UploadedAvatar> {
  if (!file.type.startsWith("video/")) throw new Error("Choose a video file.");
  if (file.size > MAX_VIDEO_BYTES) throw new Error(`Video must be under ${MAX_AVATAR_VIDEO_MB} MB.`);

  const metadata = await inspectVideo(file);
  if (!Number.isFinite(metadata.duration) || metadata.duration > MAX_AVATAR_VIDEO_SECONDS + 0.35) {
    throw new Error(`Video must be ${MAX_AVATAR_VIDEO_SECONDS} seconds or shorter.`);
  }

  if (!supabase || !userId) {
    return { url: URL.createObjectURL(file), kind: "video", remote: false };
  }

  const extension = file.type.includes("webm")
    ? "webm"
    : file.type.includes("quicktime")
      ? "mov"
      : "mp4";
  const path = `${userId}/avatar-video-${Date.now()}.${extension}`;
  const failed = await uploadObject("avatars", path, file, {
    contentType: file.type || "video/mp4",
    cacheControl: "3600",
  });
  if (failed) throw new Error(failed);

  return { url: publicUrl(path), kind: "video", remote: true };
}

export async function uploadBannerPhoto(file: File, userId: string | null): Promise<UploadedBanner> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a photo file.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error(`Image must be under ${MAX_AVATAR_IMAGE_MB} MB.`);

  const blob = await compressImage(file, 1600, 600, 0.82);

  if (!supabase || !userId) {
    return { url: await blobToDataUrl(blob), remote: false };
  }

  const path = `${userId}/banner-${Date.now()}.jpg`;
  const failed = await uploadObject("avatars", path, blob, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
  });
  if (failed) throw new Error(failed);

  return { url: publicUrl(path), remote: true };
}

/** Uploads the cover frame chosen in the editor so the feed uses it. */
export async function uploadPostCover(dataUrl: string, userId: string | null): Promise<string | null> {
  if (!supabase || !userId) return null;
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${userId}/post-cover-${Date.now()}.jpg`;
  const failed = await uploadObject("posts", path, blob, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
  });
  if (failed) throw new Error(failed);
  return postPublicUrl(path);
}

export const MAX_POST_VIDEO_SECONDS = 180;
export const MAX_POST_VIDEO_MB = 100;

const MAX_POST_VIDEO_BYTES = MAX_POST_VIDEO_MB * 1024 * 1024;

export interface UploadedPostMedia {
  posterUrl: string;
  mediaUrl: string;
  mediaKind: "video" | "image";
  durationSeconds: number | null;
}

function postPublicUrl(path: string): string {
  if (!supabase) return "";
  const { data } = supabase.storage.from("posts").getPublicUrl(path);
  return data.publicUrl;
}

/** Grabs the cover frame from the clip so the grid and feed have a still. */
function captureVideoFrame(file: File, atSecond: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;

    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      if (blob) resolve(blob);
      else reject(new Error("Could not read a cover frame from that video."));
    };

    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(atSecond, Math.max(0, (video.duration || 1) / 2));
    };
    video.onseeked = () => {
      const width = 1080;
      const height = 1920;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context || !video.videoWidth || !video.videoHeight) {
        finish(null);
        return;
      }
      const sourceAspect = video.videoWidth / video.videoHeight;
      const targetAspect = width / height;
      let sx = 0;
      let sy = 0;
      let sw = video.videoWidth;
      let sh = video.videoHeight;
      if (sourceAspect > targetAspect) {
        sw = video.videoHeight * targetAspect;
        sx = (video.videoWidth - sw) / 2;
      } else {
        sh = video.videoWidth / targetAspect;
        sy = (video.videoHeight - sh) / 2;
      }
      context.drawImage(video, sx, sy, sw, sh, 0, 0, width, height);
      canvas.toBlob((blob) => finish(blob), "image/jpeg", 0.82);
    };
    video.onerror = () => finish(null);
    video.src = objectUrl;
  });
}

/**
 * Uploads the media a post needs: the clip (or photo) plus a cover image.
 * Photos become their own cover, so a still post needs only one object.
 */
export async function uploadPostMedia(file: File, userId: string | null): Promise<UploadedPostMedia> {
  if (!supabase || !userId) throw new Error("Sign in to post.");

  const stamp = Date.now();

  if (file.type.startsWith("image/")) {
    if (file.size > MAX_IMAGE_BYTES) throw new Error(`Photo must be under ${MAX_AVATAR_IMAGE_MB} MB.`);
    const blob = await compressImage(file, 1080, 1920, 0.85);
    const path = `${userId}/post-${stamp}.jpg`;
    const failed = await uploadObject("posts", path, blob, {
      contentType: "image/jpeg",
      cacheControl: "31536000",
    });
    if (failed) throw new Error(failed);
    const url = postPublicUrl(path);
    return { posterUrl: url, mediaUrl: url, mediaKind: "image", durationSeconds: null };
  }

  if (!file.type.startsWith("video/")) throw new Error("Choose a video or a photo.");

  if (file.size > MAX_POST_VIDEO_BYTES) throw new Error("File is larger than 100 MB.");

  const metadata = await inspectVideo(file);
  if (!Number.isFinite(metadata.duration)) throw new Error("That video could not be read.");
  if (metadata.duration > MAX_POST_VIDEO_SECONDS + 0.5) {
    throw new Error("Clip is longer than 3 minutes.");
  }

  const extension = file.type.includes("webm")
    ? "webm"
    : file.type.includes("quicktime")
      ? "mov"
      : "mp4";

  const mediaPath = `${userId}/post-${stamp}.${extension}`;
  const mediaFailed = await uploadObject("posts", mediaPath, file, {
    contentType: file.type || "video/mp4",
    cacheControl: "31536000",
  });
  if (mediaFailed) throw new Error(mediaFailed);

  let posterUrl = "";
  try {
    const frame = await captureVideoFrame(file, 0.1);
    const posterPath = `${userId}/post-${stamp}-cover.jpg`;
    const posterFailed = await uploadObject("posts", posterPath, frame, {
      contentType: "image/jpeg",
      cacheControl: "31536000",
    });
    if (!posterFailed) posterUrl = postPublicUrl(posterPath);
  } catch {
    // A clip with no cover still posts; the grid falls back to a placeholder.
  }

  return {
    posterUrl,
    mediaUrl: postPublicUrl(mediaPath),
    mediaKind: "video",
    durationSeconds: Math.round(metadata.duration),
  };
}
