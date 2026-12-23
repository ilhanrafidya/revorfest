/** Apple-style ease-out curve used across the app. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** The three speeds of the app: controls and sheets, content, cinematic moments. */
export const DUR = { fast: 0.35, base: 0.6, cine: 1.0 } as const;

export const SPRING_SNAPPY = { type: "spring", stiffness: 400, damping: 34 } as const;
export const SPRING_SOFT = { type: "spring", stiffness: 220, damping: 22 } as const;
