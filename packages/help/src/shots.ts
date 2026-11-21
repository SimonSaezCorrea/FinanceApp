import MANIFEST from "../shots/manifest.json";
import type { ShotSize, ShotSources } from "./render";

/**
 * Spec 043 — the URLs of the screenshots. Vite (the app) and Astro (the site) emit each `.webp`
 * with a hash and put only strings in the bundle; the size comes from `shots/manifest.json`.
 */
const URLS = import.meta.glob<string>("../shots/**/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

const SIZES = MANIFEST as Record<string, { desktop: ShotSize; phone: ShotSize }>;

/** Every screenshot file, for the catalog's check. */
export function shotFiles(): string[] {
  return Object.keys(URLS);
}

export function shotManifest(): Record<string, unknown> {
  return SIZES;
}

export function shotSources(id: string): ShotSources {
  const url = (variant: string) => {
    const found = URLS[`../shots/${id}/${variant}.webp`];
    if (!found) throw new Error(`Help screenshot missing: shots/${id}/${variant}.webp`);
    return found;
  };
  const size = SIZES[id];
  if (!size) throw new Error(`Help screenshot "${id}" has no entry in shots/manifest.json`);
  return {
    light: { desktop: url("desktop-light"), phone: url("phone-light") },
    dark: { desktop: url("desktop-dark"), phone: url("phone-dark") },
    size,
  };
}
