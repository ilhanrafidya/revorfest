"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { unlock } from "@/lib/sound";

/** Opens Wrapped. The tap is also what lets its music start. */
export function WrappedLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} onClick={unlock} />;
}
