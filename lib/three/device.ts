/** Decides whether 3D runs at all, and how hard it may push the GPU. */
export type Tier = "off" | "low" | "high";

const KEY = "rf-3d"; // "off" disables 3D on this device, "on" skips the checks

function pref(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** `rf-3d=on` in localStorage: keep 3D running however slow it is (used for testing). */
export const forced = () => pref() === "on";

let probed: boolean | null = null;
function hasGpu(): boolean {
  if (probed !== null) return probed;
  try {
    const c = document.createElement("canvas");
    // software renderers are refused: the 2D version looks better than 3D at 5 fps
    const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: pref() !== "on" });
    probed = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    probed = false;
  }
  return probed;
}

export function tier(): Tier {
  if (typeof window === "undefined") return "off";
  const p = pref();
  if (p === "off") return "off";
  if (p !== "on") {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return "off";
    const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
    if (nav.connection?.saveData) return "off";
    if (nav.deviceMemory != null && nav.deviceMemory <= 2) return "off";
  }
  if (!hasGpu()) return "off";
  return (navigator.hardwareConcurrency ?? 8) <= 4 ? "low" : "high";
}

type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };
const orientation = () => (typeof window !== "undefined" ? (window.DeviceOrientationEvent as OrientationCtor | undefined) : undefined);

/** iPhones share the gyro only after a tap; elsewhere it can start by itself. */
export function needsGyroTap(): boolean {
  return typeof orientation()?.requestPermission === "function" && matchMedia("(pointer: coarse)").matches;
}
export function gyroIsFree(): boolean {
  return !!orientation() && !needsGyroTap() && matchMedia("(pointer: coarse)").matches;
}
/** Call straight from a tap handler. */
export async function askGyro(): Promise<boolean> {
  try {
    return (await orientation()?.requestPermission?.()) === "granted";
  } catch {
    return false;
  }
}
