/**
 * Caption worker: runs a small Whisper model on the phone itself, so no
 * service, key or payment is needed. The model is downloaded once and cached
 * by the browser.
 */
import { env, pipeline } from "@xenova/transformers";

env.allowLocalModels = false;

type Asr = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{ chunks?: { text: string; timestamp: [number, number | null] }[]; text?: string }>;

/** One model at a time, so a phone does not hold two models in memory. */
let recogniser: { model: string; asr: Promise<Asr> } | null = null;

function load(model: string, onProgress: (fraction: number) => void): Promise<Asr> {
  if (recogniser?.model === model) return recogniser.asr;
  const asr = pipeline("automatic-speech-recognition", model, {
    quantized: true,
    progress_callback: (report: { status?: string; progress?: number }) => {
      if (report.status === "progress" && typeof report.progress === "number") {
        onProgress(report.progress / 100);
      }
    },
  }) as unknown as Promise<Asr>;
  recogniser = { model, asr };
  asr.catch(() => {
    if (recogniser?.model === model) recogniser = null;
  });
  return asr;
}

self.addEventListener("message", (event: MessageEvent) => {
  const data = event.data as
    | { id: number; audio: Float32Array; model?: string; language?: string }
    | undefined;
  if (!data) return;
  const { id, audio } = data;
  const model = data.model || "Xenova/whisper-tiny.en";
  const language = data.language || "en";
  void (async () => {
    try {
      const asr = await load(model, (fraction) =>
        (self as unknown as Worker).postMessage({ type: "progress", id, stage: "model", fraction }),
      );
      // The English models know one language, so they take no language hint.
      const hint = language !== "en" && language !== "auto" && !model.endsWith(".en");
      const result = await asr(audio, {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true,
        ...(hint ? { language } : {}),
      });
      const chunks = (result.chunks ?? []).map((chunk) => ({
        text: chunk.text ?? "",
        timestamp: chunk.timestamp,
      }));
      (self as unknown as Worker).postMessage({ type: "done", id, chunks });
    } catch (error) {
      (self as unknown as Worker).postMessage({
        type: "error",
        id,
        message: error instanceof Error ? error.message : "The caption model could not run.",
      });
    }
  })();
});
