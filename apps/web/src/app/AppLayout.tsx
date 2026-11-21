import * as RadixDialog from "@radix-ui/react-dialog";
import {
  ArrowLeftRight,
  CircleDollarSign,
  CopyPlus,
  CreditCard,
  HandCoins,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  Plus,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  LifeBuoy,
  CircleHelp,
  Upload,
  UserRound,
  Wallet,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation } from "react-router";

import { rememberSection } from "../domains/support/lib/lastSection";

import { minWidth } from "@finance/ui/breakpoints";
import { useAuth } from "../domains/auth/hooks/useAuth";
import { ThemeSync } from "../domains/profile/components/ThemeSync";
import { useHasUnseenReleaseNotes } from "../domains/release-notes/hooks/useReleaseNotes";
import { TransactionCreateModal } from "../domains/transactions/components/TransactionCreateModal";
import { HelpPanelProvider } from "../domains/help/hooks/useHelpPanel";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { getInitials } from "../shared/lib/initials";
import { LeaveDialog } from "./LeaveDialog";
import { preloadAllPages } from "./lazyPages";
import { useMediaQuery } from "@finance/ui/src/shared/lib/useMediaQuery";
import { BrandLogo } from "@finance/ui/src/shared/ui/brand-logo";
import { BrandMark } from "@finance/ui/src/shared/ui/brand-mark";
import { Button } from "@finance/ui/src/shared/ui/button";
import { keepOpenOnToast } from "@finance/ui/src/shared/ui/overlay";

interface NavItem {
  to: string;
  key: string;
  icon: LucideIcon;
  end?: boolean;
}

const PANEL: NavItem = { to: "/", key: "nav.dashboard", icon: LayoutDashboard, end: true };
const ACCOUNTS: NavItem = { to: "/accounts", key: "accounts.title", icon: Wallet };
const MOVEMENTS: NavItem = { to: "/transactions", key: "transactions.title", icon: ArrowLeftRight };
const IMPORT: NavItem = { to: "/import", key: "import.title", icon: Upload };
const CUSTOM_FIELDS: NavItem = {
  to: "/custom-fields",
  key: "nav.customFields",
  icon: SlidersHorizontal,
};
const TEMPLATES: NavItem = { to: "/templates", key: "nav.templates", icon: CopyPlus };
const INSTALLMENTS: NavItem = { to: "/installments", key: "installments.title", icon: CreditCard };
const DEBTS: NavItem = { to: "/debts", key: "debts.title", icon: HandCoins };
const RECURRING: NavItem = { to: "/recurring", key: "recurring.title", icon: Repeat };
const SAVINGS: NavItem = { to: "/savings", key: "savings.title", icon: PiggyBank };
/** Novedades (spec 038): not a section of the person's money, so it sits by the profile, with a
 * dot while there is a deploy the account hasn't seen. */
const WHATS_NEW: NavItem = { to: "/whats-new", key: "nav.whatsNew", icon: Sparkles };
const SUPPORT: NavItem = { to: "/support", key: "nav.support", icon: LifeBuoy };
/** "Cómo usar mifik" (spec 043): the usage guide, above "Ayuda y sugerencias". */
const HELP: NavItem = { to: "/help", key: "nav.help", icon: CircleHelp };
const EXCHANGE_RATES: NavItem = {
  to: "/exchange-rates",
  key: "nav.exchangeRates",
  icon: CircleDollarSign,
};

/** Grouped by what each section IS for the user: their money, what they've committed to, their
 * goals, the economic indicators (reference data, not theirs — dólar, UF, and later others), and
 * settings (how the app records their movements, not money itself).
 * Investments is left out until it exists (an item that leads nowhere is daily noise). */
const GROUPS: { key: string | null; items: NavItem[] }[] = [
  { key: null, items: [PANEL] },
  { key: "nav.groups.money", items: [ACCOUNTS, MOVEMENTS, IMPORT] },
  { key: "nav.groups.commitments", items: [INSTALLMENTS, DEBTS, RECURRING] },
  { key: "nav.groups.goals", items: [SAVINGS] },
  { key: "nav.groups.indicators", items: [EXCHANGE_RATES] },
  { key: "nav.groups.settings", items: [CUSTOM_FIELDS, TEMPLATES] },
];

/** Phone: four destinations and "+" in the tab bar; everything else in the "Más" sheet. */
const TAB_ITEMS: NavItem[] = [PANEL, ACCOUNTS, MOVEMENTS];
const SHEET_ITEMS: NavItem[] = [
  INSTALLMENTS,
  DEBTS,
  RECURRING,
  SAVINGS,
  IMPORT,
  EXCHANGE_RATES,
  CUSTOM_FIELDS,
  TEMPLATES,
  HELP,
  SUPPORT,
  WHATS_NEW,
];

/** Every destination of the shell, for the usage guide's coverage check (spec 043). */
// eslint-disable-next-line react-refresh/only-export-components -- read by the guide's coverage test only
export const NAV_DESTINATIONS: string[] = [
  ...GROUPS.flatMap((g) => g.items.map((i) => i.to)),
  HELP.to,
  SUPPORT.to,
  WHATS_NEW.to,
  "/profile",
];

const SIDEBAR_COLLAPSED_KEY = "finance.sidebarCollapsed";

function readCollapsed(): boolean {
  return globalThis.localStorage?.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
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

/** The rail's own label: shown on hover AND on keyboard focus (a native `title` does neither
 * reliably, and never on touch). The control keeps its `aria-label`; this is visual only. */
function RailTip({ children }: Readonly<{ children: string }>) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-full top-1/2 z-40 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium text-background opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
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

/**
 * The open sidebar: brand + collapse, "Nuevo movimiento", the grouped sections and the user.
 * The active section is a soft fill with a thin mark at the edge, not a solid block competing
 * with the content.
 */
function SidebarOpen({
  onCollapse,
  onNew,
  onLeave,
}: Readonly<{ onCollapse?: () => void; onNew: () => void; onLeave: () => void }>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const needsVerification = user?.emailVerified === false;
  const unseenNews = useHasUnseenReleaseNotes();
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

      <Button className="mt-2 w-full" onClick={onNew}>
        <Plus className="h-4 w-4" aria-hidden />
        {t("transactions.new")}
      </Button>

      <nav aria-label={t("nav.menu")} className="mt-1 flex flex-1 flex-col">
        {GROUPS.map((group) => (
          <div key={group.key ?? "top"} className="flex flex-col gap-0.5">
            {group.key ? (
              <p className="px-2.5 pb-1 pt-4 text-xs font-semibold text-muted-foreground">
                {t(group.key)}
              </p>
            ) : (
              <span className="pt-3" />
            )}
            {group.items.map(({ to, key, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "relative flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary/10 font-semibold text-primary before:absolute before:-left-3 before:bottom-2 before:top-2 before:w-[3px] before:rounded-r before:bg-primary"
                      : "text-foreground hover:bg-muted",
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                {t(key)}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <NavLink
        to={HELP.to}
        className={({ isActive }) =>
          cn(
            "mt-4 flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
            isActive
              ? "bg-primary/10 font-semibold text-primary"
              : "text-foreground hover:bg-muted",
          )
        }
      >
        <CircleHelp className="h-4 w-4 shrink-0" aria-hidden />
        {t(HELP.key)}
      </NavLink>

      <NavLink
        to={SUPPORT.to}
        className={({ isActive }) =>
          cn(
            "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
            isActive
              ? "bg-primary/10 font-semibold text-primary"
              : "text-foreground hover:bg-muted",
          )
        }
      >
        <LifeBuoy className="h-4 w-4 shrink-0" aria-hidden />
        {t(SUPPORT.key)}
      </NavLink>

      <NavLink
        to={WHATS_NEW.to}
        className={({ isActive }) =>
          cn(
            "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
            isActive
              ? "bg-primary/10 font-semibold text-primary"
              : "text-foreground hover:bg-muted",
          )
        }
      >
        <span className="relative">
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
          {unseenNews ? <AttentionDot className="-right-1 -top-1 h-2 w-2" /> : null}
        </span>
        {t(WHATS_NEW.key)}
        {unseenNews ? <span className="sr-only">{` · ${t("nav.whatsNewUnseen")}`}</span> : null}
      </NavLink>

      <div className="mt-1 flex items-center gap-1 border-t pt-3">
        <NavLink
          to="/profile"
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
  onNew,
  onLeave,
}: Readonly<{ onExpand?: () => void; onNew: () => void; onLeave: () => void }>) {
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
      <button
        type="button"
        onClick={onNew}
        aria-label={t("transactions.new")}
        className={cn(
          RAIL_BUTTON,
          "mt-1 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
        )}
      >
        <Plus className="h-5 w-5" aria-hidden />
        <RailTip>{t("transactions.new")}</RailTip>
      </button>

      <nav aria-label={t("nav.menu")} className="mt-1 flex flex-col items-center gap-1">
        {GROUPS.map((group, gi) => (
          <div key={group.key ?? "top"} className="flex flex-col items-center gap-1">
            {gi > 0 ? <span className="my-1 h-px w-7 bg-border" aria-hidden /> : null}
            {group.items.map(({ to, key, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                aria-label={t(key)}
                className={({ isActive }) =>
                  cn(
                    RAIL_BUTTON,
                    isActive && "bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary",
                  )
                }
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden />
                <RailTip>{t(key)}</RailTip>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="mt-auto flex flex-col items-center gap-1 border-t pt-3">
        <NavLink
          to={HELP.to}
          aria-label={t(HELP.key)}
          className={({ isActive }) =>
            cn(
              RAIL_BUTTON,
              isActive && "bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary",
            )
          }
        >
          <CircleHelp className="h-[18px] w-[18px]" aria-hidden />
          <RailTip>{t(HELP.key)}</RailTip>
        </NavLink>
        <NavLink
          to={SUPPORT.to}
          aria-label={t(SUPPORT.key)}
          className={({ isActive }) =>
            cn(
              RAIL_BUTTON,
              isActive && "bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary",
            )
          }
        >
          <LifeBuoy className="h-[18px] w-[18px]" aria-hidden />
          <RailTip>{t(SUPPORT.key)}</RailTip>
        </NavLink>
        <NavLink
          to={WHATS_NEW.to}
          aria-label={newsLabel}
          className={({ isActive }) =>
            cn(
              RAIL_BUTTON,
              isActive && "bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary",
            )
          }
        >
          <span className="relative">
            <Sparkles className="h-[18px] w-[18px]" aria-hidden />
            {unseenNews ? <AttentionDot className="-right-1 -top-1 h-2 w-2" /> : null}
          </span>
          <RailTip>{newsLabel}</RailTip>
        </NavLink>
        <NavLink to="/profile" aria-label={profileLabel} className={RAIL_BUTTON}>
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

/** Phone: the bottom tab bar (in thumb reach) and the "Más" sheet with the rest. */
function PhoneNav({ onNew, onLeave }: Readonly<{ onNew: () => void; onLeave: () => void }>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const needsVerification = user?.emailVerified === false;
  const unseenNews = useHasUnseenReleaseNotes();
  const moreAttention = needsVerification || unseenNews;
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const inSheet = [...SHEET_ITEMS.map((i) => i.to), "/profile"].some((to) =>
    pathname.startsWith(to),
  );

  const tab = (active: boolean) =>
    cn(
      "flex flex-col items-center gap-0.5 rounded-lg py-1 text-xs sm:text-[11px] transition-colors",
      active ? "font-semibold text-primary" : "text-muted-foreground",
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
          onClick={onNew}
          aria-label={t("transactions.new")}
          className="flex justify-center pb-1"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md transition-transform duration-150 active:scale-95">
            <Plus className="h-5 w-5" aria-hidden />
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

      <RadixDialog.Root open={moreOpen} onOpenChange={setMoreOpen}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-overlay bg-black/50" />
          <RadixDialog.Content
            onInteractOutside={keepOpenOnToast}
            className="fixed inset-x-0 bottom-0 z-modal flex flex-col gap-3 rounded-t-2xl border-t bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-3 focus:outline-none"
          >
            <span className="mx-auto h-1 w-9 rounded-full bg-border2" aria-hidden />
            <RadixDialog.Title className="sr-only">{t("nav.moreSections")}</RadixDialog.Title>
            <div className="grid grid-cols-3 gap-2">
              {[...SHEET_ITEMS, { to: "/profile", key: "profile.title", icon: UserRound }].map(
                ({ to, key, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        // A two-line label ("Columnas propias") stays centred, and every tile keeps one height.
                        "flex min-h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-3 text-center text-xs font-medium leading-tight transition-colors",
                        isActive ? "bg-primary/10 text-primary" : "bg-muted text-foreground",
                      )
                    }
                  >
                    <span className="relative">
                      <Icon className="h-5 w-5 text-primary" aria-hidden />
                      {(to === "/profile" && needsVerification) ||
                      (to === WHATS_NEW.to && unseenNews) ? (
                        <AttentionDot className="-right-1 -top-0.5" />
                      ) : null}
                    </span>
                    {t(key)}
                  </NavLink>
                ),
              )}
            </div>
            <div className="flex items-center gap-2 border-t pt-3">
              <UserAvatar
                name={user?.name}
                email={user?.email}
                className="h-8 w-8 text-xs"
                attention={needsVerification}
              />
              <span className="min-w-0 flex-1 truncate text-sm">{user?.name || user?.email}</span>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  setMoreOpen(false);
                  onLeave();
                }}
                className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <LogOut className="h-4 w-4" aria-hidden />
                {t("nav.leave.button")}
              </button>
            </div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    </>
  );
}

/**
 * Signed-in shell. Three forms, by viewport (the stage table in `breakpoints.ts`):
 *  - phone (< `sm`): a top bar with the brand, the bottom tab bar and the "Más" sheet;
 *  - tablet (`sm` to `lg`): the sidebar as a rail of icons, always;
 *  - from `lg`: the open sidebar, which the user can contract to the rail (remembered).
 * Contracting switches at once — no width animation: it's a frequent gesture, and animating
 * the width would slide the whole page. "Nuevo movimiento" is reachable from every form, so the
 * modal lives here.
 */
export function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useTranslation();
  const isTablet = useMediaQuery(minWidth("sm"));
  const isLarge = useMediaQuery(minWidth("lg"));
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [newOpen, setNewOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const rail = !isLarge || collapsed;
  const { pathname } = useLocation();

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

  const openNew = () => setNewOpen(true);
  const openLeave = () => setLeaveOpen(true);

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
              // The rail can't scroll: overflow would clip its labels, which stick out to the right.
              rail
                ? "w-[4.5rem] items-center gap-1 px-2 py-3"
                : "scrollbar-thin w-60 overflow-y-auto p-3",
            )}
          >
            {rail ? (
              <SidebarRail
                onExpand={isLarge ? () => setCollapsed(false) : undefined}
                onNew={openNew}
                onLeave={openLeave}
              />
            ) : (
              <SidebarOpen
                onCollapse={() => setCollapsed(true)}
                onNew={openNew}
                onLeave={openLeave}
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

        {isTablet ? null : <PhoneNav onNew={openNew} onLeave={openLeave} />}
        <TransactionCreateModal open={newOpen} onOpenChange={setNewOpen} />
        <LeaveDialog open={leaveOpen} onOpenChange={setLeaveOpen} />
      </div>
    </HelpPanelProvider>
  );
}
