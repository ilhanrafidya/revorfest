/** Drag, hover and gyro in one place. Yaw is free (spin the card round); pitch is limited. */
export type Tilt = {
  yaw: number;
  pitch: number;
  /** Returns true while anything is still moving. */
  step: (dt: number, t: number) => boolean;
  spin: (turns: number) => void;
  gyro: (on: boolean) => void;
  dispose: () => void;
};

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export function createTilt(el: HTMLElement, wake: () => void, o: { snap?: number; maxPitch?: number; idle?: boolean } = {}): Tilt {
  const snap = o.snap ?? Math.PI;
  const maxPitch = o.maxPitch ?? 0.5;
  let yaw = 0, pitch = 0, vy = 0, vp = 0; // simulated
  let base = 0; // resting yaw, a multiple of `snap`
  let hx = 0, hy = 0; // hover
  let gx = 0, gy = 0, g0: [number, number] | null = null; // gyro
  let drag: { id: number; x: number; y: number; t: number } | null = null;
  let touched = -10, now = 0;

  const down = (e: PointerEvent) => {
    if (drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    el.setPointerCapture(e.pointerId);
    vy = vp = 0;
    el.style.cursor = "grabbing";
    wake();
  };
  const move = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.id) {
      const dt = Math.max((e.timeStamp - drag.t) / 1000, 0.004);
      const dx = (e.clientX - drag.x) * 0.0085;
      const dy = (e.clientY - drag.y) * 0.006;
      yaw += dx;
      pitch = clamp(pitch + dy, -maxPitch * 1.3, maxPitch * 1.3);
      vy = vy * 0.6 + (dx / dt) * 0.4;
      vp = 0;
      drag = { id: drag.id, x: e.clientX, y: e.clientY, t: e.timeStamp };
    } else if (e.pointerType === "mouse") {
      const r = el.getBoundingClientRect();
      hx = ((e.clientX - r.left) / r.width - 0.5) * 0.62;
      hy = ((e.clientY - r.top) / r.height - 0.5) * 0.42;
    }
    touched = now;
    wake();
  };
  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    el.style.cursor = "grab";
    // land on the side the throw was heading for
    base = Math.round((yaw + clamp(vy, -14, 14) * 0.16) / snap) * snap;
    touched = now;
    wake();
  };
  const leave = () => {
    hx = hy = 0;
    wake();
  };
  const orient = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    g0 ??= [e.beta, e.gamma]; // however the phone is held now counts as straight
    gy = clamp((e.beta - g0[0]) / 60, -0.45, 0.45);
    gx = clamp((e.gamma - g0[1]) / 55, -0.6, 0.6);
    touched = now;
    wake();
  };

  el.style.cursor = "grab";
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("pointerleave", leave);

  return {
    get yaw() {
      return yaw;
    },
    get pitch() {
      return pitch;
    },
    step(dt, t) {
      now = t;
      // a slow sway so the foil shows itself; it rests after a while to save battery
      const calm = o.idle === false ? 0 : 1 - clamp((t - Math.max(touched, 0) - 18) / 3, 0, 1);
      const sway = calm * clamp((t - touched - 0.8) / 1.5, 0, 1);
      if (!drag) {
        const ty = base + hx + gx + Math.sin(t * 0.6) * 0.11 * sway;
        const tp = hy + gy + Math.sin(t * 0.44 + 1) * 0.045 * sway;
        const n = Math.max(1, Math.ceil(dt / 0.008));
        const h = dt / n;
        for (let i = 0; i < n; i++) {
          vy += ((ty - yaw) * 62 - vy * 11.5) * h;
          vp += ((tp - pitch) * 62 - vp * 13) * h;
          yaw += vy * h;
          pitch += vp * h;
        }
      }
      return !!drag || calm > 0 || Math.abs(vy) + Math.abs(vp) > 0.002;
    },
    spin(turns) {
      base += turns * Math.PI * 2;
      wake();
    },
    gyro(on) {
      g0 = null;
      gx = gy = 0;
      window.removeEventListener("deviceorientation", orient);
      if (on) window.addEventListener("deviceorientation", orient);
      wake();
    },
    dispose() {
      window.removeEventListener("deviceorientation", orient);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
    },
  };
}
