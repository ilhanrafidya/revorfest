"use client";

import dynamic from "next/dynamic";
import { tier } from "@/lib/three/device";

/** Every 3D component enters the app through here, so Three.js is never part of a page's first load. */
export const Card3D = dynamic(() => import("./card-3d"), { ssr: false });

/** Starts the download early (on tap, before the data has arrived). */
export function preloadCard3D() {
  if (tier() !== "off") void import("./card-3d");
}

export const Walkout3D = dynamic(() => import("./walkout-3d"), { ssr: false });
export function preloadWalkout() {
  if (tier() !== "off") void import("./walkout-3d");
}

export const Cabinet3D = dynamic(() => import("./cabinet-3d"), { ssr: false });
export function preloadCabinet() {
  if (tier() !== "off") void import("./cabinet-3d");
}

export const Kits3D = dynamic(() => import("./kits-3d"), { ssr: false });

export const Pitch3D = dynamic(() => import("./pitch-3d"), { ssr: false });
