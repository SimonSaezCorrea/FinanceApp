import { useState } from "react";
import {
  ArrowLeftRight,
  ChevronRight,
  CircleDollarSign,
  CircleHelp,
  CopyPlus,
  CreditCard,
  HandCoins,
  LayoutDashboard,
  PiggyBank,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  Upload,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";
import { ResponsiveSurface } from "@finance/ui/src/shared/ui/overlay";

import { APP_AREAS, areaLabelKey, trailPaths, type AppArea } from "../lib/appAreas";

/** Each screen with the icon the sidebar gives it, so the tree reads like the app. */
const AREA_ICON: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  accounts: Wallet,
  transactions: ArrowLeftRight,
  import: Upload,
  installments: CreditCard,
  debts: HandCoins,
  recurring: Repeat,
  savings: PiggyBank,
  "exchange-rates": CircleDollarSign,
  "custom-fields": SlidersHorizontal,
  templates: CopyPlus,
  profile: UserRound,
  "whats-new": Sparkles,
  other: CircleHelp,
};

/** "Cuentas › Detalle de una cuenta › Facturación" — the chosen node and its parents. */
export function AreaBreadcrumb({ path }: Readonly<{ path: string }>) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
      {trailPaths(path).map((p, i, all) => (
        <span key={p} className="inline-flex items-center gap-1">
          <span className={i === all.length - 1 ? "font-medium" : "text-muted-foreground"}>
            {t(areaLabelKey(p))}
          </span>
          {i < all.length - 1 ? (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          ) : null}
        </span>
      ))}
    </span>
  );
}

function AreaNode({
  node,
  path,
  depth,
  selected,
  expanded,
  onPress,
}: Readonly<{
  node: AppArea;
  path: string;
  depth: number;
  selected: string;
  expanded: ReadonlySet<string>;
  onPress: (path: string, hasChildren: boolean) => void;
}>) {
  const { t } = useTranslation();
  const name = t(areaLabelKey(path));
  const hasChildren = Boolean(node.children?.length);
  const open = hasChildren && expanded.has(path);
  const isSelected = selected === path;
  // Inside the selection's trail (a parent of what is chosen): marked lightly so the way down reads.
  const onTrail = !isSelected && selected.startsWith(`${path}/`);
  const Icon = depth === 0 ? AREA_ICON[node.key] : undefined;

  return (
    <li
      role="treeitem"
      aria-selected={isSelected}
      aria-expanded={hasChildren ? open : undefined}
      aria-level={depth + 1}
    >
      <button
        type="button"
        onClick={() => onPress(path, hasChildren)}
        className={cn(
          "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isSelected
            ? "bg-primary/15 font-semibold text-foreground"
            : onTrail
              ? "font-medium text-foreground hover:bg-muted"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        {/* Whether it has parts, at the start of the row where the eye begins (a leaf keeps the
            slot empty so names line up). */}
        <span aria-hidden className="grid h-4 w-4 shrink-0 place-items-center">
          {hasChildren ? (
            <ChevronRight
              className={cn(
                "h-4 w-4 text-muted-foreground transition-transform duration-150",
                open && "rotate-90",
                (isSelected || onTrail) && "text-primary",
              )}
            />
          ) : null}
        </span>
        {/* The choice itself: a radio-like dot, filled on the chosen one. */}
        <span
          aria-hidden
          className={cn(
            "grid h-4 w-4 shrink-0 place-items-center rounded-full border",
            isSelected ? "border-primary" : "border-border2",
          )}
        >
          {isSelected ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
        </span>
        {Icon ? (
          <Icon
            className={cn("h-4 w-4 shrink-0", isSelected || onTrail ? "text-primary" : "")}
            aria-hidden
          />
        ) : null}
        <span className="min-w-0 flex-1">{name}</span>
      </button>
      {open ? (
        // A guide line down the side: which screen these parts belong to.
        <ul role="group" className="ml-5 mt-0.5 flex flex-col gap-0.5 border-l border-border2 pl-1">
          {node.children!.map((child) => (
            <AreaNode
              key={child.key}
              node={child}
              path={`${path}/${child.key}`}
              depth={depth + 1}
              selected={selected}
              expanded={expanded}
              onPress={onPress}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * "¿Dónde ocurrió?" (specs/042): the chosen part of the app as a breadcrumb, and "Cambiar" opens the
 * whole app as a tree — each screen and the parts of it where something can go wrong. Pressing a
 * row marks it; one with parts also opens (pressed again once marked, it closes), and only the way
 * down to what is marked stays open — choosing another closes the rest. Nothing changes until "Aceptar", which appears with what is marked; closing the window keeps the previous choice.
 */
export function AreaPicker({
  value,
  onChange,
  disabled,
  id,
  describedBy,
}: Readonly<{
  value: string;
  onChange: (path: string) => void;
  disabled?: boolean;
  id?: string;
  describedBy?: string;
}>) {
  const { t } = useTranslation();
  const TopIcon = AREA_ICON[value.split("/").filter(Boolean)[0] ?? ""];
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(value);
  // Only the way down to what is marked stays open: its parents and itself (unless pressed again).
  const [selfClosed, setSelfClosed] = useState(false);
  const changed = pending !== value;
  const expanded = new Set(trailPaths(pending).filter((p) => !(selfClosed && p === pending)));

  const show = () => {
    setPending(value);
    setSelfClosed(false);
    setOpen(true);
  };

  const press = (path: string, hasChildren: boolean) => {
    if (path === pending) {
      // Pressing the marked one again closes or reopens its parts.
      if (hasChildren) setSelfClosed((v) => !v);
      return;
    }
    // Marking another closes whatever was open outside its own way down.
    setPending(path);
    setSelfClosed(false);
  };

  const accept = () => {
    onChange(pending);
    setOpen(false);
  };

  return (
    <>
      {/* The choice reads as a field: the screen's icon, the breadcrumb and a "Cambiar" cue on
          the same line, the whole box pressable — not a lone button floating beside the text. */}
      <button
        type="button"
        id={id}
        onClick={show}
        disabled={disabled}
        aria-describedby={describedBy}
        className={cn(
          "group flex min-h-10 w-full items-center gap-3 rounded-md border border-input bg-background px-3 py-2 text-left text-sm transition-colors",
          "hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "disabled:cursor-not-allowed",
        )}
      >
        {TopIcon ? <TopIcon className="h-4 w-4 shrink-0 text-primary" aria-hidden /> : null}
        <span className="min-w-0 flex-1">
          <AreaBreadcrumb path={value} />
        </span>
        <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary">
          {t("support.form.areaChange")}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </button>
      <ResponsiveSurface
        open={open}
        onOpenChange={setOpen}
        title={t("support.form.areaTitle")}
        description={t("support.form.areaDescription")}
        footer={
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-sm" aria-live="polite">
              <span className="block text-xs text-muted-foreground">
                {t("support.form.areaSelected")}
              </span>
              <AreaBreadcrumb path={pending} />
            </div>
            {changed ? (
              <Button type="button" onClick={accept} className="shrink-0">
                {t("support.form.areaAccept")}
              </Button>
            ) : null}
          </div>
        }
      >
        <ul role="tree" aria-label={t("support.form.areaTitle")} className="flex flex-col gap-0.5">
          {APP_AREAS.map((node) => (
            <AreaNode
              key={node.key}
              node={node}
              path={`/${node.key}`}
              depth={0}
              selected={pending}
              expanded={expanded}
              onPress={press}
            />
          ))}
        </ul>
      </ResponsiveSurface>
    </>
  );
}
