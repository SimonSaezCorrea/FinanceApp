import { useCallback, useEffect, useState } from "react";

/**
 * Observed width of an element, in px (`null` until first measured), plus the ref
 * to put on it: `const [ref, width] = useElementWidth()`.
 *
 * For layouts that must respond to the space they actually got rather than to the
 * viewport: the same 1024px screen gives a table ~160px less room when the
 * sidebar is expanded, and a viewport media query can't see that difference. Use
 * a Tailwind breakpoint whenever the viewport IS the question; use this when a
 * sibling can change the available width.
 *
 * The ref is a CALLBACK ref held in state, not a `useRef` object, so the effect
 * re-runs the moment the node actually enters the DOM. With a `useRef` the effect
 * ran once on mount and gave up if the element wasn't there yet — which is exactly
 * what happens behind a `if (isLoading) return <LoadingState/>` early return: the
 * width stayed `null` forever and the view was stuck on its narrow layout until
 * something remounted it (e.g. revisiting with a warm query cache).
 */
export function useElementWidth(): [(el: HTMLElement | null) => void, number | null] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState<number | null>(null);

  // Seed the width in the ref callback itself, not in the effect: waiting for the
  // observer's first callback would render one frame with the fallback layout and
  // then swap it, and doing it inside the effect is a cascading render.
  const ref = useCallback((el: HTMLElement | null) => {
    setElement(el);
    if (el) setWidth(el.getBoundingClientRect().width);
  }, []);

  useEffect(() => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return [ref, width];
}

/**
 * Width a record view needs before it can afford a second column beside its main
 * content (the account detail's cards aside). Measured on the VIEW: at a 1280px
 * viewport the shell gets ~1152px with the sidebar collapsed (aside fits) and
 * ~992px with it expanded (cards move into their own tab instead) — the same
 * screen, two different answers, which is why this can't be a breakpoint.
 */
export const ASIDE_MIN_WIDTH = 1100;

/**
 * Width a row-based table needs before its per-column desktop layout still
 * fits, below which it collapses to the stacked compact list. ONE value for
 * every such table in the app (Movimientos, Cuotas, Facturación) — they used
 * to disagree (860/860/640px of container), which is what let their compact
 * layouts drift into three different shapes instead of one shared row format.
 */
export const TABLE_ROW_MIN_WIDTH = 760;

/**
 * Width the profile needs before it shows its settings as two panes (section list beside the
 * open section) instead of a list that opens each section as its own screen (specs/029):
 * 280px of section list + 32px gap + ~508px of content, the least at which a security row (icon,
 * title, status, button) still fits on one line. Measured on the profile itself, for the same
 * reason as the others: at a 1024px viewport it gets ~736px with the sidebar expanded (one
 * column) and ~900px with it collapsed (two panes).
 */
export const PROFILE_PANES_MIN_WIDTH = 820;

/**
 * Width "Columnas propias" needs to show its list beside the open column's detail: 280px of list
 * + 24px gap + ~520px of detail, the least at which a values table with two currencies fits.
 * Below it the list opens each column as its own screen, like the profile.
 */
export const CUSTOM_FIELDS_PANES_MIN_WIDTH = 820;

/**
 * Width "Plantillas" needs to show its list beside the open template's detail, the same layout
 * as "Columnas propias": 288px of list + 24px gap + ~500px of detail (the preview card and its
 * rows). Below it the list opens each template as its own screen.
 */
export const TEMPLATES_PANES_MIN_WIDTH = 820;

/**
 * Width "Novedades" needs to show its versions beside the chosen one: 256px of list + 24px gap +
 * ~440px of text. Below it the versions become a row of chips above the text.
 */
export const RELEASE_NOTES_PANES_MIN_WIDTH = 720;
/** Ayuda y sugerencias (specs/042): "Mis mensajes" beside the form from this width of the page. */
export const SUPPORT_PANES_MIN_WIDTH = 760;
/** Cómo usar mifik (spec 043): the index of sections beside the open guide from this width. */
export const HELP_PANES_MIN_WIDTH = 720;
/** Cómo usar mifik: the "En esta página" rail sits beside the guide from this width. */
export const HELP_RAIL_MIN_WIDTH = 1000;
/** Importar: the accounts list sits beside the chosen account's actions from this width. */
export const IMPORT_PANES_MIN_WIDTH = 640;
/** Cuentas: the accounts list sits beside the chosen account (its card and movements) from this width. */
export const ACCOUNTS_PANES_MIN_WIDTH = 640;
/** From here the two-pane views show their full detail; below it (tablet) they trim it. */
export const PANES_ROOMY_MIN_WIDTH = 1000;
