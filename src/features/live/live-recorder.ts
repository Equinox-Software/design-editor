// Records the live page as a video.

import { m } from "../../paraglide/messages.js";
import type { Level } from "../../ui/alert.ts";

/** Records only an element of this tab, where the browser can (Chromium). */
async function cropToElement(track: MediaStreamTrack | undefined, element: HTMLElement): Promise<void> {
  const { CropTarget } = window as unknown as { CropTarget?: { fromElement(element: Element): Promise<unknown> } };
  const croppable: (MediaStreamTrack & { cropTo?: (target: unknown) => Promise<void> }) | undefined = track;
  if (!CropTarget || !croppable?.cropTo) return;
  // Rejects when another tab or a window was chosen, which is then recorded whole.
  await CropTarget.fromElement(element)
    .then((target) => croppable.cropTo!(target))
    .catch(() => undefined);
}

interface ActiveRecording {
  recorder: MediaRecorder;
  stream: MediaStream;
  startedAt: number;
  timer: number;
  saved: boolean;
}

export interface RecorderHooks {
  setStatus(text: string, level?: Level | null): void;
  /** Runs right before the recording starts. */
  starting(): void;
  /** Runs when a recording starts or ends, and while it goes on. */
  changed(): void;
}

export interface PageRecorder {
  /** How long the recording has been going on; null without one. */
  readonly seconds: number | null;
  start(): Promise<void>;
  stop(save: boolean): void;
}

const VIDEO_TYPES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];

function download(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${(document.title || "live").replace(/\s*-\s*Slate$/, "").replace(/[^\w.-]+/g, "-")}-recording.webm`;
  link.click();
  URL.revokeObjectURL(url);
}

export function createPageRecorder(page: HTMLElement, hooks: RecorderHooks): PageRecorder {
  let recording: ActiveRecording | null = null;

  const stop = (save: boolean): void => {
    const active = recording;
    if (!active) return;
    recording = null;
    window.clearInterval(active.timer);
    active.recorder.stop();
    active.saved = save;
    window.setTimeout(() => {
      for (const track of active.stream.getTracks()) track.stop();
    }, 0);
    hooks.changed();
  };

  const start = async (): Promise<void> => {
    if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === "undefined") {
      hooks.setStatus(m.live_record_unsupported());
      return;
    }
    hooks.setStatus(m.live_record_share());
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: false,
        preferCurrentTab: true,
      } as DisplayMediaStreamOptions);
      await cropToElement(stream.getVideoTracks()[0], page);
      const mimeType = VIDEO_TYPES.find((type) => MediaRecorder.isTypeSupported?.(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      const active: ActiveRecording = { recorder, stream, startedAt: Date.now(), timer: window.setInterval(hooks.changed, 500), saved: true };
      recording = active;
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      });
      recorder.addEventListener("stop", () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
        if (!active.saved || blob.size === 0) return;
        download(blob);
        hooks.setStatus(m.live_record_saved());
      });
      stream.getVideoTracks()[0]?.addEventListener("ended", () => stop(true));
      hooks.starting();
      recorder.start(1000);
      hooks.changed();
      hooks.setStatus(m.live_record_running());
    } catch (error) {
      recording = null;
      hooks.setStatus(error instanceof Error && error.name === "NotAllowedError" ? m.live_record_cancelled() : m.live_record_failed());
      hooks.changed();
    }
  };

  return {
    get seconds() {
      return recording && Math.floor((Date.now() - recording.startedAt) / 1000);
    },
    start,
    stop,
  };
}
