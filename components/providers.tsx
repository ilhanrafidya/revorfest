"use client";

import { LazyMotion, MotionConfig, domMax } from "motion/react";
import type { ReactNode } from "react";
import { KitProvider } from "./kit-provider";
import { DUR, EASE } from "@/lib/motion";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domMax}>
      <MotionConfig reducedMotion="user" transition={{ duration: DUR.base, ease: EASE }}>
        <KitProvider>{children}</KitProvider>
      </MotionConfig>
    </LazyMotion>
  );
}
