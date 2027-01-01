import type { ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

import { anchoredPanelRect, type PanelRect } from "../lib/anchoredPanel";
import { cn } from "../lib/cn";
import { Input } from "./input";

/** Floor for the panel of an `inline` control, which shrink-wraps its own text. */
const PANEL_MIN_WIDTH = 240;

/** Taller than the shared default: a two-line option takes 48px, so 240 showed only four. */
const PANEL_MAX_HEIGHT = 320;

/** The panel's height with every option in it (rows as styled below), up to its cap: the room it
 * needs before flipping above the control, so a short list doesn't flip for nothing. */
function neededHeight(options: SearchableSelectOption[], hideSearch: boolean): number {
  const rows = options.reduce((sum, o) => sum + (o.description ? 48 : 32), 0);
  return Math.min(PANEL_MAX_HEIGHT, rows + 10 + (hideSearch ? 0 : 41));
}

export interface SearchableSelectOption {
  value: string;
  label: string;
  /** Extra terms the search box also matches, beyond the visible label — e.g. an
   * institution's legal name and its other commercial brands, which the user may
   * well type ("Copec Pay", "Banefe") without them being the label shown. */
  keywords?: string[];
  /** A muted second line under `label` — e.g. an account's "Corriente · Banco de
   * Chile · 001-2345678-90". Shown both in the dropdown row and, for the
   * SELECTED option, on the closed control — the same two-line shape a debt's
   * "Cuenta asociada" detail row already uses, so a picker and its own read-only
   * display never disagree on how much identifies an account. */
  description?: string;
  /** Leading icon, shown in both the dropdown row and (for the SELECTED
   * option) the closed control — e.g. a category's icon, same shape
   * `Combobox`'s own `renderOption`/`adornment` already give free-text
   * pickers. Omit for a picker that doesn't need one (most don't). */
  icon?: ReactNode;
  /** Renders this option greyed-out and unpickable — e.g. a product an
   * existing account can never convert into. Still shown (never hidden): a
   * disabled option with its own reason is a real answer, disappearing
   * silently isn't. */
  disabled?: boolean;
  /** Tooltip on a disabled option, explaining why it can't be picked. */
  disabledReason?: string;
}

interface Props {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  noResultsLabel?: string;
  /** Overrides what the closed control shows for the current `value` (defaults
   * to the matching option's `label`) — e.g. a currency picker whose dropdown
   * list reads "Dólar estadounidense (USD)" but the closed control just shows
   * "USD". Ignored when nothing is selected. */
  displayValue?: string;
  /** Suppresses an option's `description` on the CLOSED control while still
   * showing it in the dropdown list — for a narrow field (a half-width
   * "Moneda" column) where the two-line closed shape wraps/truncates badly.
   * The list keeps the full two-line row either way. */
  hideDescriptionWhenClosed?: boolean;
  disabled?: boolean;
  /** A short list (three types) needs no search box: the panel is just the options. */
  hideSearch?: boolean;
  className?: string;
  /** Extra classes on the OPEN dropdown panel — `className` only ever reaches
   * the closed trigger, which is portaled separately from the panel. */
  panelClassName?: string;
  /**
   * `control` (default) is the bordered form field. `inline` is the label/value
   * row form: no border, no background, right-aligned — the value reads as text
   * with a chevron, and only the panel says it is a picker.
   */
  variant?: "control" | "inline";
  /**
   * Overrides an `inline` control's own default panel alignment ("end" — it
   * assumes the control sits at the right edge of its row, the usual
   * label/value shape). Pass "start" when the control instead sits at the
   * LEFT of its row — e.g. a short prefix picker before another field, the
   * way a phone's calling code sits before its number — so the panel grows
   * rightward from the control instead of leftward past it. Ignored for
   * `control`, which is always left-anchored to its own (usually full) width.
   */
  align?: "start" | "end";
  "aria-label"?: string;
}

/**
 * A `fixed` child is positioned against the VIEWPORT — unless an ancestor
 * establishes a containing block (a transform, filter, or will-change does it).
 * A Dialog's content has one WHILE its open animation runs and none once it
 * settles, so the panel's coordinates have to say which frame of reference they
 * are in instead of assuming one: assuming wrong throws the panel across the
 * screen, which is exactly what a stacked panel made visible.
 */
/**
 * A `<select>`-like control for long option lists (banks, currencies): a
 * native `<select>`'s popup can't be restyled or height-capped cross-browser,
 * which makes a 20+ item list (banks) or a 168-item one (currencies) unwieldy
 * — this instead opens a custom scrollable panel (capped by the room it has)
 * with its own styled scrollbar and a search box to filter by label.
 *
 * Portaling/positioning/dismissal mirrors Combobox: the panel targets the
 * nearest `[role="dialog"]` ancestor (not `document.body`) so Radix's focus
 * trap / dismissable-layer / body-scroll-lock — all gated on real DOM
 * containment — see it as part of the dialog instead of an outside click.
 */
export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder,
  noResultsLabel,
  displayValue,
  hideDescriptionWhenClosed = false,
  disabled,
  hideSearch = false,
  className,
  panelClassName,
  variant = "control",
  align,
  "aria-label": ariaLabel,
}: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [rect, setRect] = useState<PanelRect | null>(null);
  const [portalTarget, setPortalTarget] = useState<Element | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // See Combobox: a never-seen field name keeps Chrome's form history from
  // drawing its own suggestions on top of this panel.
  const historylessName = `search-${useId()}`;
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  function updatePosition() {
    const el = containerRef.current;
    if (!el) return;
    // Placement lives in one place for every portaled panel (see anchoredPanel).
    // The `inline` control shrink-wraps its text — and with nothing selected it is
    // barely a chevron wide — so its own width says nothing about how long the
    // options are. Same floor and right-alignment Combobox already uses; without
    // them the panel rendered as a few-pixel sliver beside the row.
    const { rect: next, portalTarget: target } = anchoredPanelRect(el, {
      maxHeight: PANEL_MAX_HEIGHT,
      minHeight: neededHeight(options, hideSearch),
      ...(variant === "inline" ? { minWidth: PANEL_MIN_WIDTH, align: align ?? "end" } : {}),
    });
    setPortalTarget(target);
    setRect(next);
  }

  function openPanel() {
    if (disabled) return;
    setQuery("");
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    updatePosition();
    searchRef.current?.focus();
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    // capture:true so scrolling inside the Dialog's own container is caught too.
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open]);

  // Opens showing the current choice. Moves the list's own scroll only: `scrollIntoView` would
  // also scroll the form behind it.
  const placed = open && rect !== null;
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>("[data-selected]");
    if (!placed || !list || !row) return;
    list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, [placed]);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? options.filter((o) =>
        [o.label, ...(o.keywords ?? [])].some((term) =>
          term.toLowerCase().includes(normalizedQuery),
        ),
      )
    : options;
  const matchedOption = options.find((o) => o.value === value);
  // Whether something is "selected" depends on whether a real OPTION matches
  // `value` — not on `value` being truthy. A picker with an explicit "none"
  // option (`{ value: "", label: "Sin cuenta" }`) has a real, showable
  // selection at `value === ""`; treating every falsy value as unselected
  // hid that option's own label (and showed a blank control) even though it
  // was the one actually chosen.
  const selectedLabel = matchedOption ? (displayValue ?? matchedOption.label) : "";
  // `displayValue` overrides the LABEL for a narrower closed-control reading
  // (e.g. a currency's bare code) — it says nothing about the description, so
  // the two-line shape still applies whenever the matched option carries one.
  const selectedDescription = hideDescriptionWhenClosed ? undefined : matchedOption?.description;
  const selectedIcon = matchedOption?.icon;

  function select(option: SearchableSelectOption) {
    onChange(option.value);
    setQuery("");
    setOpen(false);
  }

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-label={ariaLabel}
        className={cn(
          "flex w-full items-center gap-2 text-sm",
          variant === "control"
            ? "min-h-10 justify-between rounded-md border border-input bg-background px-3 py-2 text-left focus-visible:ring-2 focus-visible:ring-ring"
            : "min-h-8 justify-end text-right font-medium",
          "focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
          // `className` is ALSO applied on the wrapping div above (for a
          // caller's width override, e.g. `w-auto`) — but the border/background
          // this component actually paints live here, on the button. A caller
          // overriding those (e.g. dropping the fill) was silently landing on
          // an element that has neither, so nothing visible changed.
          className,
        )}
      >
        {selectedIcon}
        {selectedDescription ? (
          <span className={cn("flex min-w-0 flex-col", variant === "inline" && "items-end")}>
            <span className="truncate">{selectedLabel}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">
              {selectedDescription}
            </span>
          </span>
        ) : (
          <span className={cn("truncate", !selectedLabel && "text-muted-foreground")}>
            {selectedLabel || placeholder || ""}
          </span>
        )}
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>

      {open && rect && portalTarget
        ? createPortal(
            (() => {
              // A panel anchored by `bottom` has flipped ABOVE the control (not
              // enough room below) — the search box stays adjacent to the
              // control either way by rendering LAST instead of first, so it
              // ends up at the visual bottom of the flipped panel, right next
              // to the trigger, rather than stranded at its far edge.
              const flippedUp = rect.bottom !== undefined;
              const searchBox = hideSearch ? null : (
                <div className={cn("p-1", flippedUp ? "border-t" : "border-b")}>
                  <Input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    name={historylessName}
                    autoComplete="off"
                    spellCheck={false}
                    data-1p-ignore
                    data-lpignore="true"
                    className="h-8"
                  />
                </div>
              );
              const optionList = (
                <div
                  ref={listRef}
                  className="scrollbar-thin relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-1"
                >
                  {filtered.length > 0 ? (
                    filtered.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        disabled={o.disabled}
                        data-selected={o.value === value || undefined}
                        title={o.disabled ? o.disabledReason : undefined}
                        onClick={() => select(o)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-sm hover:bg-muted",
                          o.value === value && "bg-muted font-medium",
                          o.disabled && "cursor-not-allowed opacity-40 hover:bg-transparent",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {o.icon}
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate">{o.label}</span>
                            {o.description ? (
                              <span className="truncate text-xs font-normal text-muted-foreground">
                                {o.description}
                              </span>
                            ) : null}
                          </span>
                        </span>
                        {o.value === value ? (
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        ) : null}
                      </button>
                    ))
                  ) : (
                    <p className="px-2.5 py-1.5 text-sm text-muted-foreground">{noResultsLabel}</p>
                  )}
                </div>
              );
              return (
                <div
                  ref={panelRef}
                  // Above a panel stacked on another panel (see `Drawer`), which the
                  // old Tailwind z-class sat just below.
                  style={{
                    top: rect.top,
                    bottom: rect.bottom,
                    left: rect.left,
                    width: rect.width,
                    maxHeight: rect.maxHeight,
                    zIndex: 1370,
                  }}
                  className={cn(
                    "fixed flex flex-col overflow-hidden rounded-md border bg-card shadow-md",
                    panelClassName,
                  )}
                >
                  {flippedUp ? (
                    <>
                      {optionList}
                      {searchBox}
                    </>
                  ) : (
                    <>
                      {searchBox}
                      {optionList}
                    </>
                  )}
                </div>
              );
            })(),
            portalTarget,
          )
        : null}
    </div>
  );
}
