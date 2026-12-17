/**
 * A small upload queue: one file at a time, failed items kept for a retry.
 * The caller supplies the upload function, so this stays storage agnostic.
 */

export type UploadState = "queued" | "uploading" | "failed" | "done";

export interface QueuedUpload {
  id: string;
  postId?: string;
  file: File;
  kind: "video" | "image";
  state: UploadState;
  progress: number;
  error?: string;
  createdAt: number;
  objectUrl?: string;
  url?: string;
}

export interface UploadQueueOptions {
  onProgress?: (upload: QueuedUpload) => void;
  upload: (upload: QueuedUpload) => Promise<string>;
}

export interface UploadQueue {
  add: (file: File, kind: "video" | "image", postId?: string) => QueuedUpload;
  retry: (id: string) => Promise<void>;
  list: () => QueuedUpload[];
  clearDone: () => void;
  cancel: (id: string) => void;
}

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function previewUrl(file: File): string | undefined {
  try {
    return URL.createObjectURL(file);
  } catch {
    return undefined;
  }
}

function releaseUrl(url: string | undefined) {
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Nothing to release.
  }
}

export function createUploadQueue(options: UploadQueueOptions): UploadQueue {
  const items: QueuedUpload[] = [];
  let running = false;

  const emit = (item: QueuedUpload) => {
    try {
      options.onProgress?.({ ...item });
    } catch {
      // A listener must never stop the queue.
    }
  };

  /** Runs queued items in order. Never rejects. */
  async function run(): Promise<void> {
    if (running) return;
    running = true;

    try {
      for (;;) {
        const next = items.find((item) => item.state === "queued");
        if (!next) break;

        next.state = "uploading";
        next.error = undefined;
        next.progress = 0.15;
        emit(next);

        try {
          const url = await options.upload(next);
          // The item may have been cancelled while it was in flight.
          if (!items.includes(next)) continue;
          next.url = url;
          next.progress = 1;
          next.state = "done";
        } catch (error) {
          if (!items.includes(next)) continue;
          next.state = "failed";
          next.error =
            error instanceof Error && error.message
              ? error.message
              : "Upload failed. Try again.";
        }

        emit(next);
      }
    } finally {
      running = false;
    }
  }

  return {
    add(file, kind, postId) {
      const item: QueuedUpload = {
        id: newId(),
        postId,
        file,
        kind,
        state: "queued",
        progress: 0,
        createdAt: Date.now(),
        objectUrl: kind === "image" ? previewUrl(file) : undefined,
      };
      items.push(item);
      emit(item);
      void run();
      return { ...item };
    },

    retry(id) {
      const item = items.find((entry) => entry.id === id);
      if (!item || item.state === "done" || item.state === "uploading") {
        return Promise.resolve();
      }
      item.state = "queued";
      item.error = undefined;
      item.progress = 0;
      emit(item);
      return run();
    },

    list() {
      return items.map((item) => ({ ...item }));
    },

    clearDone() {
      for (let index = items.length - 1; index >= 0; index -= 1) {
        if (items[index].state === "done") {
          releaseUrl(items[index].objectUrl);
          items.splice(index, 1);
        }
      }
    },

    cancel(id) {
      const index = items.findIndex((entry) => entry.id === id);
      if (index < 0) return;
      if (items[index].state === "done") return;
      releaseUrl(items[index].objectUrl);
      items.splice(index, 1);
    },
  };
}
