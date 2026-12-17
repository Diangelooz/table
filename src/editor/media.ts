import type { EditorAsset } from "./types";

function seek(video: HTMLVideoElement, seconds: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", finish);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, 1500);
    video.addEventListener("seeked", finish);
    video.currentTime = seconds;
  });
}

function objectUrl(url: string) {
  return url.startsWith("blob:");
}

/** Reads length, size and a poster frame from a video URL. */
export async function probeVideo(url: string): Promise<{
  duration: number;
  width: number;
  height: number;
  thumbnail: string;
}> {
  const video = document.createElement("video");
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("loadedmetadata", done);
      resolve();
    };
    video.addEventListener("loadedmetadata", done);
    video.onerror = () => reject(new Error("That clip could not be opened."));
    window.setTimeout(done, 4000);
  });

  let duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0) {
    // Browser recordings report Infinity until the element is pushed past the end.
    duration = await new Promise<number>((resolve) => {
      const check = () => {
        if (Number.isFinite(video.duration) && video.duration > 0) {
          window.clearTimeout(timer);
          video.removeEventListener("durationchange", check);
          resolve(video.duration);
        }
      };
      const timer = window.setTimeout(() => {
        video.removeEventListener("durationchange", check);
        resolve(video.duration);
      }, 2500);
      video.addEventListener("durationchange", check);
      video.currentTime = 1e7;
    });
  }
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("That clip's length could not be read.");

  await seek(video, Math.min(0.15, duration / 2));

  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  let thumbnail = "";
  if (context && video.videoWidth) {
    const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const drawWidth = video.videoWidth * scale;
    const drawHeight = video.videoHeight * scale;
    context.drawImage(
      video,
      (canvas.width - drawWidth) / 2,
      (canvas.height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    thumbnail = canvas.toDataURL("image/jpeg", 0.6);
  }

  const width = video.videoWidth || 0;
  const height = video.videoHeight || 0;
  if (objectUrl(url)) video.removeAttribute("src");
  return { duration, width, height, thumbnail };
}

let assetCounter = 0;

/** Turns an imported file into an asset with real metadata and a poster frame. */
export async function assetFromFile(file: File, fallbackIndex: number): Promise<EditorAsset> {
  const url = URL.createObjectURL(file);
  try {
    const probed = await probeVideo(url);
    assetCounter += 1;
    const name = file.name.replace(/\.[^.]+$/, "").trim() || `Clip ${fallbackIndex}`;
    return {
      id: `asset-${Date.now()}-${assetCounter}`,
      name: name.slice(0, 40),
      kind: "video",
      url,
      duration: probed.duration,
      width: probed.width,
      height: probed.height,
      thumbnail: probed.thumbnail,
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/** Reads the length of an audio file, or 0 when the browser can't open it. */
export function probeAudio(url: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement("audio");
    let settled = false;
    const done = (value: number) => {
      if (settled) return;
      settled = true;
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("error", onError);
      window.clearTimeout(timer);
      audio.removeAttribute("src");
      resolve(value);
    };
    const onMeta = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      done(duration);
    };
    const onError = () => done(0);
    const timer = window.setTimeout(() => done(Number.isFinite(audio.duration) ? audio.duration : 0), 5000);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("error", onError);
    audio.preload = "metadata";
    audio.src = url;
  });
}

/** Builds evenly spaced filmstrip frames for one asset. */
export async function buildFilmstrip(url: string, duration: number, count = 8): Promise<string[]> {
  if (duration <= 0) return [];
  const video = document.createElement("video");
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  const frames: string[] = [];

  await new Promise<void>((resolve) => {
    if (video.readyState >= 1) {
      resolve();
      return;
    }
    const done = () => {
      video.removeEventListener("loadedmetadata", done);
      resolve();
    };
    video.addEventListener("loadedmetadata", done);
    window.setTimeout(done, 1500);
  });

  for (let index = 0; index < count; index += 1) {
    await seek(video, Math.min(duration - 0.03, ((index + 0.5) / count) * duration));
    if (!context || !video.videoWidth) continue;
    const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const drawWidth = video.videoWidth * scale;
    const drawHeight = video.videoHeight * scale;
    context.drawImage(
      video,
      (canvas.width - drawWidth) / 2,
      (canvas.height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    frames.push(canvas.toDataURL("image/jpeg", 0.55));
  }
  video.removeAttribute("src");
  return frames;
}
