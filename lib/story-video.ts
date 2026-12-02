"use client";

import { CLIP_RECT } from "./story-layout";
import { pickMime } from "./trim-clip";

export type VideoSession = { v: HTMLVideoElement; ctx: AudioContext | null; node: MediaElementAudioSourceNode | null };

/** Call synchronously inside the tap (Safari only lets a video with sound play from a gesture). */
export function prepareStoryVideo(src: string): VideoSession {
  const v = document.createElement("video");
  v.crossOrigin = "anonymous"; // needed to record the canvas; Blob URLs send CORS headers
  v.src = src;
  v.playsInline = true;
  v.preload = "auto";
  let ctx: AudioContext | null = null;
  let node: MediaElementAudioSourceNode | null = null;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    node = ctx.createMediaElementSource(v);
    void ctx.resume().catch(() => null);
  } catch {
    ctx = null;
    node = null;
  }
  v.play().then(() => v.pause()).catch(() => null);
  return { v, ctx, node };
}

export function closeStoryVideo(s: VideoSession) {
  s.v.pause();
  s.v.removeAttribute("src");
  s.ctx?.close().catch(() => null);
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Plays the clip inside the story frame and records it to a 1080×1920 video file. */
export async function renderStoryVideo(s: VideoSession, frameUrl: string, onProgress: (p: number) => void): Promise<File> {
  const mime = pickMime();
  if (!mime || !("captureStream" in HTMLCanvasElement.prototype)) throw new Error("unsupported");
  const res = await fetch(frameUrl, { cache: "no-store" });
  if (!res.ok) throw new Error("frame");
  const frame = await createImageBitmap(await res.blob());
  const { v } = s;
  await new Promise<void>((ok, bad) => {
    if (v.readyState >= 2) return ok();
    v.oncanplay = () => ok();
    v.onerror = () => bad(new Error("video"));
  });
  v.pause();
  await new Promise<void>((ok) => {
    if (v.currentTime === 0) return ok();
    v.onseeked = () => ok();
    v.currentTime = 0;
  });

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  const R = CLIP_RECT;
  const ix = R.x + R.border;
  const iy = R.y + R.border;
  const iw = R.w - R.border * 2;
  const ih = R.h - R.border * 2;
  const vw = v.videoWidth || 16;
  const vh = v.videoHeight || 9;
  const k = Math.max(iw / vw, ih / vh); // cover
  const dw = vw * k;
  const dh = vh * k;
  const draw = () => {
    c.drawImage(frame, 0, 0, W, H);
    c.save();
    roundRect(c, ix, iy, iw, ih, R.radius - R.border);
    c.clip();
    c.fillStyle = "#000";
    c.fillRect(ix, iy, iw, ih);
    c.drawImage(v, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
    c.restore();
  };
  draw();

  const stream = canvas.captureStream(30);
  let dest: MediaStreamAudioDestinationNode | null = null;
  if (s.ctx && s.node) {
    try {
      dest = s.ctx.createMediaStreamDestination();
      s.node.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      dest = null;
    }
  }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_500_000, audioBitsPerSecond: 128_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((ok) => (rec.onstop = () => ok()));

  let raf = 0;
  const loop = () => {
    draw();
    onProgress(v.duration ? Math.min(1, v.currentTime / v.duration) : 0);
    if (v.ended) {
      if (rec.state !== "inactive") rec.stop();
      return;
    }
    raf = requestAnimationFrame(loop);
  };
  await s.ctx?.resume().catch(() => null);
  try {
    await v.play();
  } catch {
    v.muted = true;
    await v.play();
  }
  rec.start(250);
  raf = requestAnimationFrame(loop);
  v.onended = () => {
    draw();
    if (rec.state !== "inactive") setTimeout(() => rec.state !== "inactive" && rec.stop(), 120);
  };
  await stopped;
  cancelAnimationFrame(raf);
  stream.getTracks().forEach((t) => t.stop());
  onProgress(1);
  const type = mime.split(";")[0];
  return new File([new Blob(chunks, { type })], `story.${type.includes("webm") ? "webm" : "mp4"}`, { type });
}
