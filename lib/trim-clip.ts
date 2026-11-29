// Trims + compresses a video in the browser: plays the chosen window onto a ~540p canvas (smaller on retry) and records it
// (MediaRecorder) with its audio routed through Web Audio. Works in Safari (MP4) and Chrome (MP4/WebM).

export const MAX_CLIP_SEC = 15;
export const MIN_CLIP_SEC = 3;

export function pickMime() {
  const opts = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return opts.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
}

export function canTrim() {
  return typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!pickMime() && "captureStream" in HTMLCanvasElement.prototype;
}

function fit(w: number, h: number, long = 1280) {
  const k = Math.min(1, long / Math.max(w, h));
  // even numbers keep H.264 encoders happy
  return { w: Math.round((w * k) / 2) * 2, h: Math.round((h * k) / 2) * 2 };
}

export type TrimResult = { video: File; poster: File | null };
export type TrimQuality = { long: number; bps: number; fps: number };

/** Tried in order until the file is small enough. Safari can ignore the bitrate hint, but never the canvas size. */
export const QUALITY_LADDER: TrimQuality[] = [
  { long: 960, bps: 1_100_000, fps: 30 }, // ~540p
  { long: 854, bps: 800_000, fps: 24 }, // ~480p
  { long: 640, bps: 550_000, fps: 24 }, // ~360p
];

type Session = { v: HTMLVideoElement; ctx: AudioContext | null; node: MediaElementAudioSourceNode | null; ready: Promise<void> };

/**
 * Call this synchronously inside the tap handler (before any await). Safari only lets a video with sound play when
 * play() comes straight from a user gesture, so the element + audio graph are unlocked here once and reused for
 * every rung of the quality ladder (the 2nd/3rd rung would otherwise be blocked).
 */
export function prepareTrim(src: string): Session {
  const v = document.createElement("video");
  v.src = src;
  v.playsInline = true;
  v.preload = "auto";
  v.crossOrigin = "anonymous";
  let ctx: AudioContext | null = null;
  let node: MediaElementAudioSourceNode | null = null;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    node = ctx.createMediaElementSource(v); // audio goes into the graph, not the speaker
    void ctx.resume().catch(() => null);
  } catch {
    ctx = null;
    node = null;
  }
  // unlock playback while we still hold the gesture
  const unlock = v.play().then(() => v.pause()).catch(() => null);
  const ready = new Promise<void>((res, rej) => {
    if (v.readyState >= 1) return res();
    v.onloadedmetadata = () => res();
    v.onerror = () => rej(new Error("Can't read this video."));
  }).then(() => unlock.then(() => undefined));
  return { v, ctx, node, ready };
}

export function closeTrim(s: Session) {
  s.v.pause();
  s.ctx?.close().catch(() => null);
}

export async function trimClip(s: Session, start: number, end: number, onProgress: (p: number) => void, q: TrimQuality = QUALITY_LADDER[0]): Promise<TrimResult> {
  const { v } = s;
  await s.ready;
  v.pause();
  const { w, h } = fit(v.videoWidth || 1280, v.videoHeight || 720, q.long);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // seek to start, grab the poster frame
  await new Promise<void>((res) => {
    v.onseeked = () => res();
    v.currentTime = start;
  });
  ctx.drawImage(v, 0, 0, w, h);
  const poster = await new Promise<File | null>((res) => {
    const pc = document.createElement("canvas");
    const pw = Math.min(640, w);
    pc.width = pw;
    pc.height = Math.round((h * pw) / w);
    pc.getContext("2d")!.drawImage(canvas, 0, 0, pc.width, pc.height);
    pc.toBlob((b) => res(b ? new File([b], "poster.jpg", { type: "image/jpeg" }) : null), "image/jpeg", 0.78);
  });

  // video track from the canvas, audio via Web Audio (Safari has no HTMLMediaElement.captureStream)
  const stream = canvas.captureStream(q.fps);
  let dest: MediaStreamAudioDestinationNode | null = null;
  if (s.ctx && s.node) {
    try {
      dest = s.ctx.createMediaStreamDestination();
      s.node.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      dest = null; // silent clip is fine
    }
  }

  const mime = pickMime();
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: q.bps, audioBitsPerSecond: 80_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((res) => (rec.onstop = () => res()));

  let raf = 0;
  const draw = () => {
    ctx.drawImage(v, 0, 0, w, h);
    onProgress(Math.min(1, (v.currentTime - start) / (end - start)));
    if (v.currentTime >= end || v.ended) {
      v.pause();
      if (rec.state !== "inactive") rec.stop();
      return;
    }
    raf = requestAnimationFrame(draw);
  };

  await s.ctx?.resume().catch(() => null);
  try {
    await v.play();
  } catch {
    // browser still refused sound — record it muted rather than failing the whole submit
    v.muted = true;
    await v.play();
  }
  rec.start(250);
  raf = requestAnimationFrame(draw);
  await stopped;
  cancelAnimationFrame(raf);
  stream.getVideoTracks().forEach((t) => t.stop());
  if (dest) {
    try {
      s.node?.disconnect(dest);
    } catch {
      /* already gone */
    }
  }
  onProgress(1);

  const type = mime.split(";")[0] || "video/mp4";
  const blob = new Blob(chunks, { type });
  return { video: new File([blob], `clip.${type.includes("webm") ? "webm" : "mp4"}`, { type }), poster };
}
