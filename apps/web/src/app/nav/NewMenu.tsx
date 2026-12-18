import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@finance/ui/src/shared/lib/cn";

import type { NavAction } from "./useNavActions";

/**
 * "Nuevo": a menu of what can be recorded, opened by `trigger`. Arrow keys move, Enter runs, and
 * each action's letter runs it directly while the menu is open. `side="right"` opens it beside
 * the rail instead of below the button.
 */
export function NewMenu({
  actions,
  side = "bottom",
  renderTrigger,
}: Readonly<{
  actions: NavAction[];
  side?: "bottom" | "right";
  renderTrigger: (props: { open: boolean; toggle: () => void; menuId: string }) => ReactNode;
}>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Beside the rail the menu is `fixed` (the rail scrolls and would clip it): where its trigger is.
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open || side !== "right") return;
    const r = root.current?.getBoundingClientRect();
    if (r) setAnchor({ top: r.top, left: r.right + 12 });
  }, [open, side]);

  useEffect(() => {
    if (!open) return;
    items.current[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const run = (action: NavAction) => {
    setOpen(false);
    action.run();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + actions.length) % actions.length);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const byLetter = actions.find((a) => a.shortcut.toLowerCase() === e.key.toLowerCase());
    if (byLetter) {
      e.preventDefault();
      run(byLetter);
    }
  };

  return (
    <div ref={root} className="relative">
      {renderTrigger({
        open,
        menuId,
        toggle: () => {
          setActive(0);
          setOpen((o) => !o);
        },
      })}
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={t("nav.new")}
          onKeyDown={onKeyDown}
          style={side === "right" && anchor ? anchor : undefined}
          className={cn(
            "z-50 w-72 rounded-xl border bg-card p-1.5 shadow-lg",
            side === "bottom" ? "absolute left-0 top-full mt-1.5" : "fixed",
          )}
        >
          {actions.map((action, i) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                ref={(el) => {
                  items.current[i] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={i === active ? 0 : -1}
                onMouseEnter={() => setActive(i)}
                onClick={() => run(action)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left outline-none transition-colors",
                  i === active ? "bg-muted" : "",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    action.urgent ? "bg-accent/15 text-accent" : "bg-primary/10 text-primary",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{action.label}</span>
                  <span
                    className={cn(
                      "block truncate text-xs",
                      action.urgent ? "text-accent" : "text-muted-foreground",
                    )}
                  >
                    {action.hint}
                  </span>
                </span>
                <kbd
                  aria-hidden
                  className="rounded border bg-surface2 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                >
                  {action.shortcut}
                </kbd>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
