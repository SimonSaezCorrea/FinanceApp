import { useCallback, useEffect, useState } from "react";

import { PINNABLE } from "./navItems";

const PINNED_KEY = "finance.nav.pinned";
const GROUPS_KEY = "finance.nav.groups";

/** Panel is always first; up to this many sections more can be pinned under it. */
export const MAX_PINNED = 5;
/** What a person who never touched the stars sees pinned: the daily three. */
export const DEFAULT_PINNED = ["/accounts", "/transactions", "/installments"];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Private window or blocked storage: the preference just isn't remembered.
  }
}

/** Keeps only known sections, each once, at most `MAX_PINNED` (a stored list may be stale). */
function sanitize(list: unknown): string[] {
  if (!Array.isArray(list)) return DEFAULT_PINNED;
  const known = new Set(PINNABLE.map((i) => i.to));
  return [...new Set(list.filter((x): x is string => typeof x === "string" && known.has(x)))].slice(
    0,
    MAX_PINNED,
  );
}

/**
 * The sections the person pinned to the top of the sidebar, remembered in this browser. A pinned
 * section leaves its group, so it never shows twice.
 */
export function usePinnedSections() {
  const [pinned, setPinned] = useState<string[]>(() =>
    sanitize(readJson(PINNED_KEY, DEFAULT_PINNED)),
  );

  useEffect(() => writeJson(PINNED_KEY, pinned), [pinned]);

  const toggle = useCallback((to: string) => {
    setPinned((prev) => {
      if (prev.includes(to)) return prev.filter((p) => p !== to);
      if (prev.length >= MAX_PINNED) return prev;
      return [...prev, to];
    });
  }, []);

  return { pinned, toggle, full: pinned.length >= MAX_PINNED };
}

/**
 * Which groups are open. Untouched, a group is open only while it holds the section on screen;
 * once the person opens or closes one, that choice is remembered.
 */
export function useOpenGroups() {
  const [choice, setChoice] = useState<Record<string, boolean>>(() =>
    readJson<Record<string, boolean>>(GROUPS_KEY, {}),
  );

  useEffect(() => writeJson(GROUPS_KEY, choice), [choice]);

  const isOpen = useCallback(
    (key: string, holdsActive: boolean) => choice[key] ?? holdsActive,
    [choice],
  );
  const toggle = useCallback((key: string, holdsActive: boolean) => {
    setChoice((prev) => ({ ...prev, [key]: !(prev[key] ?? holdsActive) }));
  }, []);

  return { isOpen, toggle };
}
