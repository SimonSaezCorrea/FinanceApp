import * as RadixDialog from "@radix-ui/react-dialog";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  LogOut,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Star,
  Sun,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation } from "react-router";

import { rememberSection } from "../domains/support/lib/lastSection";

import { minWidth } from "@finance/ui/breakpoints";
import { useAuth } from "../domains/auth/hooks/useAuth";
import { ThemeSync } from "../domains/profile/components/ThemeSync";
import { useProfileMutations } from "../domains/profile/hooks/useProfile";
import { type ThemeMode, useTheme } from "@finance/ui/src/theme/useTheme";
import { useHasUnseenReleaseNotes } from "../domains/release-notes/hooks/useReleaseNotes";
import { TransactionCreateModal } from "../domains/transactions/components/TransactionCreateModal";
import { HelpPanelProvider } from "../domains/help/hooks/useHelpPanel";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { getInitials } from "../shared/lib/initials";
import { LeaveDialog } from "./LeaveDialog";
import { preloadAllPages } from "./lazyPages";
import { CommandPalette } from "./nav/CommandPalette";
import { NewMenu } from "./nav/NewMenu";
import {
  CATEGORIES,
  CUSTOM_FIELDS,
  DEBTS,
  EXCHANGE_RATES,
  GROUPS,
  HELP,
  IMPORT,
  INSTALLMENTS,
  isInSection,
  type NavItem,
  normalizeQuery,
  PALETTE_DESTINATIONS,
  PANEL,
  PINNABLE,
  PROFILE,
  RECURRING,
  SAVINGS,
  SUPPORT,
  TAB_ITEMS,
  TEMPLATES,
  WHATS_NEW,
} from "./nav/navItems";
import { useAttentionText } from "../domains/dashboard/hooks/useAttentionText";
import { type NavAttention, useNavAttention } from "./nav/useNavAttention";
import { type NavAction, type NewMovementMode, useNavActions } from "./nav/useNavActions";
import { MAX_PINNED, useOpenGroups, usePinnedSections } from "./nav/useNavPrefs";
import { useMediaQuery } from "@finance/ui/src/shared/lib/useMediaQuery";
import { BrandLogo } from "@finance/ui/src/shared/ui/brand-logo";
import { BrandMark } from "@finance/ui/src/shared/ui/brand-mark";
import { keepOpenOnToast } from "@finance/ui/src/shared/ui/overlay";

/** Every destination of the shell, for the usage guide's coverage check (spec 043). Importar and
 * Plantillas are reached from "Nuevo" and the palette, so they still count. */
// eslint-disable-next-line react-refresh/only-export-components -- read by the guide's coverage test only
export const NAV_DESTINATIONS: string[] = PALETTE_DESTINATIONS.map((i) => i.to);

/** Phone "Más": the sections that aren't in the tab bar, in tiles by group. */
const PHONE_GROUPS: { key: string; items: NavItem[] }[] = [
  { key: "nav.groups.commitments", items: [INSTALLMENTS, DEBTS, RECURRING] },
  { key: "nav.groups.goalsAndIndicators", items: [SAVINGS, EXCHANGE_RATES] },
  { key: "nav.groups.settings", items: [CATEGORIES, CUSTOM_FIELDS, TEMPLATES, IMPORT] },
];

const SIDEBAR_COLLAPSED_KEY = "finance.sidebarCollapsed";

function readCollapsed(): boolean {
  return globalThis.localStorage?.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
}

/** "Ctrl K" or "⌘K", as the person's keyboard says it. */
function paletteShortcut(): string {
  const platform = globalThis.navigator?.platform ?? "";
  return /Mac|iPhone|iPad/.test(platform) ? "⌘K" : "Ctrl K";
}

function UserAvatar({
  name,
  email,
  className,
  attention = false,
}: Readonly<{
  name: string | null | undefined;
  email: string | null | undefined;
  className?: string;
  /** The account's email isn't confirmed yet (specs/032): a dot on the avatar, and the Profile
   * explains it — instead of a banner on every page. */
  attention?: boolean;
}>) {
  return (
    <span className="relative inline-flex shrink-0" aria-hidden>
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground",
          className,
        )}
      >
        {getInitials(name ?? null, email ?? null)}
      </span>
      {attention ? <AttentionDot className="-right-0.5 -top-0.5" /> : null}
    </span>
  );
}

/** The amber dot that says "something to look at in your Profile". */
function AttentionDot({ className }: Readonly<{ className?: string }>) {
  return (
    <span
      className={cn("absolute h-2.5 w-2.5 rounded-full bg-warning ring-2 ring-card", className)}
    />
  );
}

/** How many things in a section need a decision: a small warm count beside its name. */
function CountBadge({ count }: Readonly<{ count: number }>) {
  return (
    <span className="ml-auto min-w-[1.25rem] rounded-full bg-accent/15 px-1.5 text-center text-xs font-semibold leading-5 text-accent">
      {count}
    </span>
  );
}

/** The rail's own label: shown on hover AND on keyboard focus (a native `title` does neither
 * reliably, and never on touch). The control keeps its `aria-label`; this is visual only. */
/**
 * The label beside a rail icon. The rail scrolls when the window is short, and a scroller clips
 * whatever sticks out of it, so the label is `fixed` and placed from its button's rect when the
 * pointer or focus arrives (a fixed box is not clipped by the scroller).
 */
function RailTip({ children }: Readonly<{ children: string }>) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const tip = ref.current;
    const host = tip?.parentElement;
    if (!tip || !host) return;
    const place = () => {
      const r = host.getBoundingClientRect();
      tip.style.top = `${r.top + r.height / 2}px`;
      tip.style.left = `${r.right + 12}px`;
    };
    host.addEventListener("mouseenter", place);
    host.addEventListener("focusin", place);
    return () => {
      host.removeEventListener("mouseenter", place);
      host.removeEventListener("focusin", place);
    };
  }, []);

  return (
    <span
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed z-40 -translate-y-1/2 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium text-background opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

const RAIL_BUTTON =
  "group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Where the brand takes you: the Panel, from every form of the shell. */
const BRAND_LINK =
  "rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const ROW =
  "relative flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors";
const rowClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    ROW,
    isActive
      ? "bg-primary/10 font-semibold text-primary before:absolute before:-left-3 before:bottom-2 before:top-2 before:w-[3px] before:rounded-r before:bg-primary"
      : "text-foreground hover:bg-muted",
  );

const FOOTER_ICON =
  "relative flex h-9 flex-1 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

/**
 * One section row with its star: pin (it moves up to "Fijados") or unpin. The star shows on
 * hover/focus, and always on a pinned row so it can be taken back.
 */
function SectionRow({
  item,
  count,
  pinned,
  canPin,
  onTogglePin,
}: Readonly<{
  item: NavItem;
  count: number;
  pinned: boolean;
  canPin: boolean;
  onTogglePin: () => void;
}>) {
  const { t } = useTranslation();
  const Icon = item.icon;
  const name = t(item.key);
  return (
    <div className="group/row relative">
      <NavLink to={item.to} end={item.end} className={(s) => cn(rowClass(s), "pr-9")}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        {count > 0 ? (
          <>
            <CountBadge count={count} />
            <span className="sr-only">{` · ${t("nav.attentionCount", { count })}`}</span>
          </>
        ) : null}
      </NavLink>
      {pinned || canPin ? (
        <button
          type="button"
          onClick={onTogglePin}
          aria-pressed={pinned}
          aria-label={pinned ? t("nav.unpin", { section: name }) : t("nav.pin", { section: name })}
          title={pinned ? t("nav.unpin", { section: name }) : t("nav.pin", { section: name })}
          className={cn(
            "absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md transition-opacity hover:bg-muted focus-visible:opacity-100",
            pinned
              ? "text-primary opacity-0 group-hover/row:opacity-100"
              : "text-muted-foreground opacity-0 group-hover/row:opacity-100",
            count > 0 && "group-hover/row:bg-card",
          )}
        >
          <Star className={cn("h-3.5 w-3.5", pinned && "fill-current")} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

/**
 * The open sidebar: brand, "Nuevo" + search, the person's pinned sections, the rest in
 * collapsible groups, and a one-row footer. A pinned section leaves its group (never shows twice)
 * and a group left empty disappears; a closed group with something due inside shows a warm dot.
 */
function SidebarOpen({
  onCollapse,
  onLeave,
  onSearch,
  actions,
  attention,
}: Readonly<{
  onCollapse?: () => void;
  onLeave: () => void;
  onSearch: () => void;
  actions: NavAction[];
  attention: NavAttention;
}>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const needsVerification = user?.emailVerified === false;
  const unseenNews = useHasUnseenReleaseNotes();
  const pins = usePinnedSections();
  const groups = useOpenGroups();
  const pinnedItems = pins.pinned
    .map((to) => PINNABLE.find((i) => i.to === to))
    .filter((i): i is NavItem => i !== undefined);
  const count = (item: NavItem) => attention.countBySection[item.to] ?? 0;

  return (
    <>
      <div className="flex items-center gap-2 px-1.5 py-2">
        <Link to="/" aria-label={t("nav.goToDashboard")} className={BRAND_LINK}>
          <BrandLogo className="h-10" title={t("brand.name")} />
        </Link>
        {onCollapse ? (
          <button
            type="button"
            onClick={onCollapse}
            aria-label={t("nav.collapse")}
            title={t("nav.collapse")}
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>

      <div className="mt-2 flex flex-col gap-2">
        <NewMenu
          actions={actions}
          renderTrigger={({ open, toggle, menuId }) => (
            <button
              type="button"
              onClick={toggle}
              aria-haspopup="menu"
              aria-expanded={open}
              aria-controls={open ? menuId : undefined}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" aria-hidden />
              {t("nav.new")}
              <ChevronDown
                className={cn("ml-auto h-4 w-4 transition-transform", open && "rotate-180")}
                aria-hidden
              />
            </button>
          )}
        />
        <button
          type="button"
          onClick={onSearch}
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K Meta+K"
          className="flex h-9 w-full items-center gap-2 rounded-lg border bg-background px-2.5 text-sm text-muted-foreground transition-colors hover:border-border2 hover:text-foreground"
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1 text-left">{t("nav.search")}</span>
          <kbd className="rounded border bg-surface2 px-1.5 py-0.5 font-mono text-[11px]">
            {paletteShortcut()}
          </kbd>
        </button>
      </div>

      <nav aria-label={t("nav.menu")} className="mt-3 flex flex-1 flex-col gap-0.5">
        <p className="flex items-baseline justify-between px-2.5 pb-1 pt-1 text-xs font-semibold text-muted-foreground">
          {t("nav.pinned")}
          <span className="font-normal tabular-nums">
            {pins.pinned.length}/{MAX_PINNED}
          </span>
        </p>
        <NavLink to={PANEL.to} end className={rowClass}>
          <PANEL.icon className="h-4 w-4 shrink-0" aria-hidden />
          {t(PANEL.key)}
        </NavLink>
        {pinnedItems.map((item) => (
          <SectionRow
            key={item.to}
            item={item}
            count={count(item)}
            pinned
            canPin
            onTogglePin={() => pins.toggle(item.to)}
          />
        ))}

        {GROUPS.map((group) => {
          const items = group.items.filter((i) => !pins.pinned.includes(i.to));
          if (items.length === 0) return null;
          const holdsActive = items.some((i) => isInSection(i, pathname));
          const open = groups.isOpen(group.key, holdsActive);
          const due = items.reduce((n, i) => n + count(i), 0);
          const panelId = `nav-group-${group.key.replace(/\W/g, "-")}`;
          return (
            <div key={group.key} className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => groups.toggle(group.key, holdsActive)}
                aria-expanded={open}
                aria-controls={panelId}
                className="mt-2 flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                <ChevronRight
                  className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-90")}
                  aria-hidden
                />
                {t(group.key)}
                {!open && due > 0 ? (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                    <span className="sr-only">{` · ${t("nav.attentionCount", { count: due })}`}</span>
                  </>
                ) : null}
                {!open ? (
                  <span className="ml-auto font-normal tabular-nums">{items.length}</span>
                ) : null}
              </button>
              {open ? (
                <div id={panelId} className="flex flex-col gap-0.5">
                  {items.map((item) => (
                    <SectionRow
                      key={item.to}
                      item={item}
                      count={count(item)}
                      pinned={false}
                      canPin={!pins.full}
                      onTogglePin={() => pins.toggle(item.to)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="mt-4 flex items-center gap-1">
        <NavLink
          to={WHATS_NEW.to}
          title={t(WHATS_NEW.key)}
          className={({ isActive }) => cn(FOOTER_ICON, isActive && "bg-primary/10 text-primary")}
        >
          <WHATS_NEW.icon className="h-4 w-4" aria-hidden />
          {unseenNews ? <AttentionDot className="right-2.5 top-1.5 h-2 w-2" /> : null}
          <span className="sr-only">
            {t(WHATS_NEW.key)}
            {unseenNews ? ` · ${t("nav.whatsNewUnseen")}` : ""}
          </span>
        </NavLink>
        <NavLink
          to={HELP.to}
          title={t(HELP.key)}
          className={({ isActive }) => cn(FOOTER_ICON, isActive && "bg-primary/10 text-primary")}
        >
          <HELP.icon className="h-4 w-4" aria-hidden />
          <span className="sr-only">{t(HELP.key)}</span>
        </NavLink>
        <NavLink
          to={SUPPORT.to}
          title={t(SUPPORT.key)}
          className={({ isActive }) => cn(FOOTER_ICON, isActive && "bg-primary/10 text-primary")}
        >
          <SUPPORT.icon className="h-4 w-4" aria-hidden />
          <span className="sr-only">{t(SUPPORT.key)}</span>
        </NavLink>
      </div>

      <div className="mt-1 flex items-center gap-1 border-t pt-3">
        <NavLink
          to={PROFILE.to}
          className={({ isActive }) =>
            cn(
              "flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              isActive && "text-foreground",
            )
          }
        >
          <UserAvatar
            name={user?.name}
            email={user?.email}
            className="h-7 w-7 text-xs"
            attention={needsVerification}
          />
          <span className="min-w-0 flex-1 text-left leading-tight">
            <span className="block truncate text-sm font-medium text-foreground">
              {user?.name || user?.email}
            </span>
            {needsVerification ? (
              <span className="block truncate text-warning">
                {t("app.emailVerification.short")}
              </span>
            ) : user?.name ? (
              <span className="block truncate">{user?.email}</span>
            ) : null}
          </span>
        </NavLink>
        <button
          type="button"
          title={t("nav.leave.button")}
          aria-label={t("nav.leave.button")}
          aria-haspopup="dialog"
          onClick={onLeave}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <LogOut className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </>
  );
}

/** The contracted sidebar: icons only, each with its own label on hover/focus, "+" on top. */
function SidebarRail({
  onExpand,
  onLeave,
  onSearch,
  actions,
  attention,
}: Readonly<{
  onExpand?: () => void;
  onLeave: () => void;
  onSearch: () => void;
  actions: NavAction[];
  attention: NavAttention;
}>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const needsVerification = user?.emailVerified === false;
  const profileLabel = needsVerification
    ? `${t("profile.title")} · ${t("app.emailVerification.short")}`
    : t("profile.title");
  const unseenNews = useHasUnseenReleaseNotes();
  const newsLabel = unseenNews
    ? `${t(WHATS_NEW.key)} · ${t("nav.whatsNewUnseen")}`
    : t(WHATS_NEW.key);
  const railGroups = [[PANEL], ...GROUPS.map((g) => g.items)];
  const activeClass = "bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary";

  return (
    <>
      <Link
        to="/"
        aria-label={t("nav.goToDashboard")}
        className={cn("group relative flex h-10 w-10 items-center justify-center", BRAND_LINK)}
      >
        <BrandMark className="h-6 w-6" />
        <RailTip>{t("nav.goToDashboard")}</RailTip>
      </Link>
      {onExpand ? (
        <button
          type="button"
          onClick={onExpand}
          aria-label={t("nav.expand")}
          className={RAIL_BUTTON}
        >
          <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden />
          <RailTip>{t("nav.expand")}</RailTip>
        </button>
      ) : null}
      <NewMenu
        actions={actions}
        side="right"
        renderTrigger={({ open, toggle, menuId }) => (
          <button
            type="button"
            onClick={toggle}
            aria-label={t("nav.new")}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            className={cn(
              RAIL_BUTTON,
              "mt-1 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
            )}
          >
            <Plus className={cn("h-5 w-5 transition-transform", open && "rotate-45")} aria-hidden />
            <RailTip>{t("nav.new")}</RailTip>
          </button>
        )}
      />
      <button
        type="button"
        onClick={onSearch}
        aria-label={t("nav.search")}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className={RAIL_BUTTON}
      >
        <Search className="h-[18px] w-[18px]" aria-hidden />
        <RailTip>{`${t("nav.search")} · ${paletteShortcut()}`}</RailTip>
      </button>

      <nav aria-label={t("nav.menu")} className="mt-1 flex flex-col items-center gap-1">
        {railGroups.map((items, gi) => (
          <div key={items[0]?.to ?? gi} className="flex flex-col items-center gap-1">
            {gi > 0 ? <span className="my-1 h-px w-7 bg-border" aria-hidden /> : null}
            {items.map(({ to, key, icon: Icon, end }) => {
              const due = attention.countBySection[to] ?? 0;
              const label =
                due > 0 ? `${t(key)} · ${t("nav.attentionCount", { count: due })}` : t(key);
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  aria-label={label}
                  className={({ isActive }) => cn(RAIL_BUTTON, isActive && activeClass)}
                >
                  <span className="relative">
                    <Icon className="h-[18px] w-[18px]" aria-hidden />
                    {due > 0 ? (
                      <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-card" />
                    ) : null}
                  </span>
                  <RailTip>{label}</RailTip>
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="mt-auto flex flex-col items-center gap-1 border-t pt-3">
        <NavLink
          to={WHATS_NEW.to}
          aria-label={newsLabel}
          className={({ isActive }) => cn(RAIL_BUTTON, isActive && activeClass)}
        >
          <span className="relative">
            <WHATS_NEW.icon className="h-[18px] w-[18px]" aria-hidden />
            {unseenNews ? <AttentionDot className="-right-1 -top-1 h-2 w-2" /> : null}
          </span>
          <RailTip>{newsLabel}</RailTip>
        </NavLink>
        <NavLink
          to={HELP.to}
          aria-label={t(HELP.key)}
          className={({ isActive }) => cn(RAIL_BUTTON, isActive && activeClass)}
        >
          <HELP.icon className="h-[18px] w-[18px]" aria-hidden />
          <RailTip>{t(HELP.key)}</RailTip>
        </NavLink>
        <NavLink
          to={SUPPORT.to}
          aria-label={t(SUPPORT.key)}
          className={({ isActive }) => cn(RAIL_BUTTON, isActive && activeClass)}
        >
          <SUPPORT.icon className="h-[18px] w-[18px]" aria-hidden />
          <RailTip>{t(SUPPORT.key)}</RailTip>
        </NavLink>
        <NavLink to={PROFILE.to} aria-label={profileLabel} className={RAIL_BUTTON}>
          <UserAvatar
            name={user?.name}
            email={user?.email}
            className="h-8 w-8 text-xs"
            attention={needsVerification}
          />
          <RailTip>{profileLabel}</RailTip>
        </NavLink>
        <button
          type="button"
          aria-label={t("nav.leave.button")}
          aria-haspopup="dialog"
          onClick={onLeave}
          className={RAIL_BUTTON}
        >
          <LogOut className="h-4 w-4" aria-hidden />
          <RailTip>{t("nav.leave.button")}</RailTip>
        </button>
      </div>
    </>
  );
}

/** A bottom sheet: the phone's "Más" and "Nuevo". */
function PhoneSheet({
  open,
  onOpenChange,
  title,
  children,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}>) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-overlay bg-black/50" />
        <RadixDialog.Content
          onInteractOutside={keepOpenOnToast}
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-modal flex max-h-[88dvh] flex-col gap-3 overflow-y-auto rounded-t-2xl border-t bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-3 focus:outline-none"
        >
          <span className="mx-auto h-1 w-9 shrink-0 rounded-full bg-border2" aria-hidden />
          <RadixDialog.Title className="sr-only">{title}</RadixDialog.Title>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

const THEME_CYCLE: ThemeMode[] = ["system", "light", "dark"];
const THEME_ICON = { system: Monitor, light: Sun, dark: Moon } as const;

/** Two settings people flip on the go, one tap each: hide balances, and the theme. */
function QuickToggles() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { updatePreferences } = useProfileMutations();
  const { mode, setMode } = useTheme();
  const hidden = user?.hideBalances ?? false;
  const ThemeIcon = THEME_ICON[mode];
  const BalanceIcon = hidden ? EyeOff : Eye;
  const chip =
    "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border bg-background px-3 text-sm font-medium transition-colors active:bg-muted";
  return (
    <div className="flex shrink-0 gap-2">
      <button
        type="button"
        aria-pressed={hidden}
        onClick={() => updatePreferences.mutate({ hideBalances: !hidden })}
        className={chip}
      >
        <BalanceIcon className="h-4 w-4 text-primary" aria-hidden />
        {hidden ? t("nav.quick.showBalances") : t("nav.quick.hideBalances")}
      </button>
      <button
        type="button"
        onClick={() => setMode(THEME_CYCLE[(THEME_CYCLE.indexOf(mode) + 1) % THEME_CYCLE.length]!)}
        className={chip}
      >
        <ThemeIcon className="h-4 w-4 text-primary" aria-hidden />
        {t(`nav.quick.theme.${mode}`)}
      </button>
    </div>
  );
}

/** Phone: the bottom tab bar (in thumb reach), "+" with the actions, and "Más" with the rest. */
function PhoneNav({
  onLeave,
  actions,
  attention,
}: Readonly<{ onLeave: () => void; actions: NavAction[]; attention: NavAttention }>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const needsVerification = user?.emailVerified === false;
  const unseenNews = useHasUnseenReleaseNotes();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [query, setQuery] = useState("");
  const sheetPaths = [...PHONE_GROUPS.flatMap((g) => g.items), HELP, SUPPORT, WHATS_NEW, PROFILE];
  const inSheet = sheetPaths.some((i) => isInSection(i, pathname));
  const sheetDue = PHONE_GROUPS.flatMap((g) => g.items).some(
    (i) => (attention.countBySection[i.to] ?? 0) > 0,
  );
  const moreAttention = needsVerification || unseenNews || sheetDue;
  const urgent = attention.items[0] ?? null;
  const attentionText = useAttentionText();

  const closeMore = () => {
    setMoreOpen(false);
    setQuery("");
  };

  const q = normalizeQuery(query);
  const hits = q
    ? [
        ...actions
          .filter((a) => normalizeQuery(`${a.label} ${a.keywords}`).includes(q))
          .map((a) => ({ id: a.id, label: a.label, icon: a.icon, run: a.run, to: null })),
        ...PALETTE_DESTINATIONS.filter((i) =>
          normalizeQuery(`${t(i.key)} ${i.keywords ?? ""}`).includes(q),
        ).map((i) => ({ id: i.to, label: t(i.key), icon: i.icon, run: null, to: i.to })),
      ]
    : [];

  const tab = (active: boolean) =>
    cn(
      "flex flex-col items-center gap-0.5 rounded-lg py-1 text-xs sm:text-[11px] transition-colors",
      active ? "font-semibold text-primary" : "text-muted-foreground",
    );

  const footerLink = (item: NavItem, dot: boolean) => (
    <NavLink
      key={item.to}
      to={item.to}
      onClick={closeMore}
      className={({ isActive }) =>
        cn(
          "relative flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-[11px] transition-colors",
          isActive ? "text-primary" : "text-muted-foreground",
        )
      }
    >
      <span className="relative">
        {item === PROFILE ? (
          <UserAvatar name={user?.name} email={user?.email} className="h-5 w-5 text-[10px]" />
        ) : (
          <item.icon className="h-5 w-5" aria-hidden />
        )}
        {dot ? <AttentionDot className="-right-1 -top-0.5 h-2 w-2" /> : null}
      </span>
      {t(item === HELP ? "nav.helpShort" : item.key)}
    </NavLink>
  );

  return (
    <>
      <nav
        aria-label={t("nav.menu")}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t bg-card px-1 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] pt-1.5"
      >
        {TAB_ITEMS.slice(0, 2).map(({ to, key, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => tab(isActive)}>
            <Icon className="h-5 w-5" aria-hidden />
            {t(key)}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setNewOpen(true)}
          aria-label={t("nav.new")}
          aria-haspopup="dialog"
          className="flex justify-center pb-1"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md transition-transform duration-150 active:scale-95">
            <Plus
              className={cn("h-5 w-5 transition-transform duration-200", newOpen && "rotate-45")}
              aria-hidden
            />
          </span>
        </button>
        {TAB_ITEMS.slice(2).map(({ to, key, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => tab(isActive)}>
            <Icon className="h-5 w-5" aria-hidden />
            {t(key)}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          className={tab(inSheet)}
        >
          <span className="relative">
            <MoreHorizontal className="h-5 w-5" aria-hidden />
            {moreAttention ? <AttentionDot className="-right-1 -top-0.5" /> : null}
          </span>
          {t("nav.more")}
          {needsVerification ? (
            <span className="sr-only">{t("app.emailVerification.short")}</span>
          ) : null}
          {unseenNews ? <span className="sr-only">{t("nav.whatsNewUnseen")}</span> : null}
        </button>
      </nav>

      <PhoneSheet open={newOpen} onOpenChange={setNewOpen} title={t("nav.new")}>
        <p className="text-sm font-semibold">{t("nav.newSheetTitle")}</p>
        <div className="flex flex-col gap-1">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => {
                  setNewOpen(false);
                  action.run();
                }}
                className="flex items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors active:bg-muted"
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                    action.urgent ? "bg-accent/15 text-accent" : "bg-primary/10 text-primary",
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden />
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
              </button>
            );
          })}
        </div>
      </PhoneSheet>

      <PhoneSheet
        open={moreOpen}
        onOpenChange={(o) => (o ? setMoreOpen(true) : closeMore())}
        title={t("nav.moreSections")}
      >
        <label className="flex h-11 shrink-0 items-center gap-2 rounded-xl border bg-background px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("nav.search")}
            placeholder={t("nav.search")}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          />
        </label>

        {q ? (
          hits.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t("nav.palette.noResults", { query })}
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {hits.map((hit) => {
                const Icon = hit.icon;
                const body = (
                  <>
                    <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <span className="text-sm font-medium">{hit.label}</span>
                  </>
                );
                const cls =
                  "flex items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors active:bg-muted";
                return hit.to ? (
                  <Link key={hit.id} to={hit.to} onClick={closeMore} className={cls}>
                    {body}
                  </Link>
                ) : (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={() => {
                      closeMore();
                      hit.run?.();
                    }}
                    className={cls}
                  >
                    {body}
                  </button>
                );
              })}
            </div>
          )
        ) : (
          <>
            <QuickToggles />
            {urgent ? (
              <Link
                to={urgent.href}
                onClick={closeMore}
                className="flex items-center gap-3 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {attentionText.title(urgent)}
                  </span>
                  <span className="block text-xs text-accent">
                    {urgent.autoPayFailed || urgent.kind === "overdrawn"
                      ? attentionText.reason(urgent, new Date())
                      : urgent.overdue
                        ? t("nav.overdue")
                        : t("nav.dueSoon")}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-accent" aria-hidden />
              </Link>
            ) : null}

            {PHONE_GROUPS.map((group) => (
              <section key={group.key} aria-label={t(group.key)} className="flex flex-col gap-1.5">
                <p className="text-xs font-semibold text-muted-foreground">{t(group.key)}</p>
                <div className="grid grid-cols-4 gap-2">
                  {group.items.map(({ to, key, icon: Icon }) => {
                    const due = attention.countBySection[to] ?? 0;
                    return (
                      <NavLink
                        key={to}
                        to={to}
                        onClick={closeMore}
                        className={({ isActive }) =>
                          cn(
                            // A two-line label ("Columnas propias") stays centred, and every tile keeps one height.
                            "relative flex min-h-[3.75rem] flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-2 text-center text-[11px] font-medium leading-tight transition-colors",
                            isActive ? "bg-primary/10 text-primary" : "bg-muted text-foreground",
                          )
                        }
                      >
                        <Icon className="h-[18px] w-[18px] text-primary" aria-hidden />
                        {t(key)}
                        {due > 0 ? (
                          <span className="absolute right-1.5 top-1.5">
                            <CountBadge count={due} />
                            <span className="sr-only">{` · ${t("nav.attentionCount", { count: due })}`}</span>
                          </span>
                        ) : null}
                      </NavLink>
                    );
                  })}
                </div>
              </section>
            ))}
          </>
        )}

        <div className="flex items-center border-t pt-2">
          {footerLink(WHATS_NEW, unseenNews)}
          {footerLink(HELP, false)}
          {footerLink(SUPPORT, false)}
          {footerLink(PROFILE, needsVerification)}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              closeMore();
              onLeave();
            }}
            className="flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-[11px] text-muted-foreground transition-colors"
          >
            <LogOut className="h-5 w-5" aria-hidden />
            {t("nav.leave.button")}
          </button>
        </div>
      </PhoneSheet>
    </>
  );
}

/**
 * Signed-in shell. Three forms, by viewport (the stage table in `breakpoints.ts`):
 *  - phone (< `sm`): a top bar with the brand and search, the bottom tab bar, "+" and "Más";
 *  - tablet (`sm` to `lg`): the sidebar as a rail of icons, always;
 *  - from `lg`: the open sidebar, which the user can contract to the rail (remembered).
 * Contracting switches at once — no width animation: it's a frequent gesture, and animating
 * the width would slide the whole page. "Nuevo" and the Ctrl K palette are reachable from every
 * form, so the movement modal and the palette live here.
 */
export function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useTranslation();
  const isTablet = useMediaQuery(minWidth("sm"));
  const isLarge = useMediaQuery(minWidth("lg"));
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [newMode, setNewMode] = useState<NewMovementMode | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const rail = !isLarge || collapsed;
  const { pathname } = useLocation();
  const attention = useNavAttention();
  const openNew = useCallback((mode: NewMovementMode) => setNewMode(mode), []);
  const actions = useNavActions(attention.items, openNew);

  useEffect(() => {
    globalThis.localStorage?.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  // "Ayuda y sugerencias" (specs/042) tells the team which section a message is probably about.
  useEffect(() => {
    rememberSection(pathname);
  }, [pathname]);

  // The sections the person hasn't opened yet: fetched in the background so switching never
  // waits on a download. Not under Vitest: a test that mounts the shell shouldn't import every page.
  useEffect(() => (import.meta.env.MODE === "test" ? undefined : preloadAllPages()), []);

  // Ctrl K / ⌘K opens the palette from anywhere in the app (and closes it again).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    globalThis.addEventListener("keydown", onKey);
    return () => globalThis.removeEventListener("keydown", onKey);
  }, []);

  const openLeave = () => setLeaveOpen(true);
  const openSearch = () => setPaletteOpen(true);

  return (
    // `app-shell`: the document itself never scrolls here (only <main> does), so
    // `styles/index.css` drops the page-scrollbar gutter for it.
    <HelpPanelProvider>
      <div className="app-shell flex h-dvh overflow-hidden">
        <ThemeSync />
        {isTablet ? (
          <aside
            className={cn(
              "relative z-20 flex h-full shrink-0 flex-col border-r bg-card",
              // The rail scrolls when the window is short (scrollbar hidden: 72px has no room for
              // one); its labels and menu are `fixed`, so the scroller doesn't clip them.
              rail
                ? "w-[4.5rem] items-center gap-1 overflow-y-auto overflow-x-hidden px-2 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                : "scrollbar-thin w-60 overflow-y-auto p-3",
            )}
          >
            {rail ? (
              <SidebarRail
                onExpand={isLarge ? () => setCollapsed(false) : undefined}
                onLeave={openLeave}
                onSearch={openSearch}
                actions={actions}
                attention={attention}
              />
            ) : (
              <SidebarOpen
                onCollapse={() => setCollapsed(true)}
                onLeave={openLeave}
                onSearch={openSearch}
                actions={actions}
                attention={attention}
              />
            )}
          </aside>
        ) : null}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {isTablet ? null : (
            <header className="flex shrink-0 items-center gap-2 border-b bg-card px-4 py-3">
              <Link to="/" aria-label={t("nav.goToDashboard")} className={BRAND_LINK}>
                <BrandLogo className="h-9" title={t("brand.name")} />
              </Link>
              <button
                type="button"
                onClick={openSearch}
                aria-label={t("nav.search")}
                aria-haspopup="dialog"
                className="ml-auto flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors active:bg-muted"
              >
                <Search className="h-5 w-5" aria-hidden />
              </button>
            </header>
          )}
          <main
            className={cn(
              "scrollbar-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden",
              !isTablet && "pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))]",
            )}
          >
            <div className="container py-6">{children}</div>
          </main>
        </div>

        {isTablet ? null : <PhoneNav onLeave={openLeave} actions={actions} attention={attention} />}
        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          actions={actions}
          attention={attention.items}
        />
        <TransactionCreateModal
          open={newMode !== null}
          onOpenChange={(o) => {
            if (!o) setNewMode(null);
          }}
          initialMode={newMode === "TRANSFER" ? "TRANSFER" : undefined}
        />
        <LeaveDialog open={leaveOpen} onOpenChange={setLeaveOpen} />
      </div>
    </HelpPanelProvider>
  );
}
