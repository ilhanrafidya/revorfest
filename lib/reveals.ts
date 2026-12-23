"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Which winners this device has already opened. A result stays sealed until someone
 * chooses to open it, everywhere in the app at once, and then never closes again.
 */
const KEY = "rf-open";
let cache: Set<string> | null = null;
const listeners = new Set<() => void>();

function opened(): Set<string> {
  if (cache) return cache;
  try {
    cache = new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]);
  } catch {
    cache = new Set();
  }
  return cache;
}

export function openSeal(id: string | null) {
  if (!id || opened().has(id)) return;
  // a new Set, so subscribers see a change
  cache = new Set([...opened(), id]);
  try {
    localStorage.setItem(KEY, JSON.stringify([...cache].slice(-120)));
  } catch {
    /* storage unavailable: it stays open until the page is left */
  }
  listeners.forEach((f) => f());
}

/** For event handlers; components use `useSeal`. */
export const isOpen = (id: string) => opened().has(id);

function subscribe(f: () => void) {
  listeners.add(f);
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    f();
  };
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", other);
  };
}

/** "unknown" on the server and during hydration, so a winner never flashes by. */
export function useSeal(id: string | null): "unknown" | "sealed" | "open" {
  return useSyncExternalStore(
    subscribe,
    () => (!id || opened().has(id) ? "open" : "sealed"),
    () => (id ? "unknown" : "open"),
  );
}

const never = () => false;
/** A test for any id. Before hydration nothing counts as open. */
export function useOpened(): (id: string) => boolean {
  const set = useSyncExternalStore(subscribe, opened, () => null);
  return useMemo(() => (set ? (id: string) => set.has(id) : never), [set]);
}

/** True only when every id is open. */
export function useAllOpen(ids: string[]): boolean | null {
  const key = ids.join("|");
  return useSyncExternalStore(
    subscribe,
    () => key === "" || key.split("|").every((id) => opened().has(id)),
    () => null,
  );
}
