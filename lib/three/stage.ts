import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { forced } from "./device";

/** What a scene gives back to the stage. */
export type SceneApi = {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Advance one frame. Return false when nothing moves any more: the loop then sleeps until `wake()`. */
  update: (dt: number, t: number) => boolean;
  resize?: (w: number, h: number) => void;
  dispose: () => void;
};
export type StageCtx = { renderer: WebGLRenderer; canvas: HTMLCanvasElement; wake: () => void };
export type Stage = { wake: () => void; dispose: () => void };

/**
 * One canvas, one render loop. Sleeps when idle, off screen or in a hidden tab, lowers its
 * resolution when frames drop, and calls `onFail` when the device can't keep up at all.
 */
export function createStage(
  host: HTMLElement,
  make: (ctx: StageCtx) => SceneApi,
  opts: { maxDpr?: number; low?: boolean; shadows?: boolean; /** "pan-y" keeps the page scrollable over the canvas */ touchAction?: string; onReady?: () => void; onFail?: () => void } = {},
): Stage {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  canvas.style.cssText = `display:block;width:100%;height:100%;touch-action:${opts.touchAction ?? "none"}`;
  let cap = Math.min(window.devicePixelRatio || 1, opts.low ? 1.5 : (opts.maxDpr ?? 2));
  renderer.setPixelRatio(cap);
  renderer.shadowMap.enabled = !!opts.shadows;
  host.appendChild(canvas);

  let raf = 0;
  let last = 0;
  let time = 0;
  let visible = true;
  let dead = false;
  let ready = false;
  let api: SceneApi | null = null;
  const floor = Math.min(cap, 1.5);
  const samples: number[] = [];
  let warm = 45; // the first frames share the phone with the page still settling
  let slow = 0;

  const fail = () => {
    if (dead) return;
    dispose();
    opts.onFail?.();
  };

  function measure(ms: number) {
    if (ms > 120) return; // tab switch or a long task, not the GPU
    if (warm > 0) return void warm--;
    samples.push(ms);
    if (samples.length < 50) return;
    const mid = samples.sort((a, b) => a - b)[25];
    samples.length = 0;
    // Low Power Mode caps rAF at 30 fps (33 ms): that is a cap, not a struggle, so the bar sits above it
    if (mid <= 38 && !(mid > 22 && mid < 30)) return void (slow = 0);
    if (++slow < 2) return;
    slow = 0;
    if (cap > floor) {
      cap = floor;
      renderer.setPixelRatio(cap);
      size();
    } else if (mid > 60 && !forced()) fail();
  }

  function frame(now: number) {
    raf = 0;
    if (dead || !api || !visible) return;
    const ms = last ? now - last : 16;
    last = now;
    if (ready) measure(ms);
    const dt = Math.min(ms / 1000, 0.05);
    time += dt;
    const more = api.update(dt, time);
    renderer.render(api.scene, api.camera);
    if (!ready) {
      ready = true;
      opts.onReady?.();
    }
    if (more) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  function wake() {
    if (!raf && !dead && visible && api) raf = requestAnimationFrame(frame);
  }
  function size() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h || !api) return;
    renderer.setSize(w, h, false);
    api.camera.aspect = w / h;
    api.camera.updateProjectionMatrix();
    api.resize?.(w, h);
    wake();
  }

  const ro = new ResizeObserver(size);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting && !document.hidden;
    last = 0;
    if (visible) wake();
  });
  const onVis = () => {
    visible = !document.hidden;
    last = 0;
    if (visible) wake();
  };
  const onLost = (e: Event) => {
    e.preventDefault();
    fail();
  };

  function dispose() {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    canvas.removeEventListener("webglcontextlost", onLost);
    api?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  try {
    api = make({ renderer, canvas, wake });
  } catch (e) {
    console.error(e);
    // let the caller finish mounting before it swaps to the fallback
    queueMicrotask(fail);
    return { wake, dispose };
  }
  canvas.addEventListener("webglcontextlost", onLost);
  document.addEventListener("visibilitychange", onVis);
  ro.observe(host);
  io.observe(host);
  size();
  // compile shaders off the main path where the browser can, then show the first frame
  const start = () => !dead && wake();
  renderer.compileAsync(api.scene, api.camera).then(start, start);
  return { wake, dispose };
}
