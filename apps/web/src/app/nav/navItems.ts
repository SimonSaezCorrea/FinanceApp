import {
  ArrowLeftRight,
  CircleDollarSign,
  CircleHelp,
  CopyPlus,
  CreditCard,
  HandCoins,
  LayoutDashboard,
  LifeBuoy,
  type LucideIcon,
  PiggyBank,
  Repeat,
  SlidersHorizontal,
  Tags,
  Sparkles,
  Upload,
  UserRound,
  Wallet,
} from "lucide-react";

export interface NavItem {
  to: string;
  key: string;
  icon: LucideIcon;
  end?: boolean;
  /** Extra words the command palette matches ("dólar", "uf" find Tipos de cambio). */
  keywords?: string;
}

export const PANEL: NavItem = { to: "/", key: "nav.dashboard", icon: LayoutDashboard, end: true };
export const ACCOUNTS: NavItem = { to: "/accounts", key: "accounts.title", icon: Wallet };
export const MOVEMENTS: NavItem = {
  to: "/transactions",
  key: "transactions.title",
  icon: ArrowLeftRight,
};
export const IMPORT: NavItem = {
  to: "/import",
  key: "import.title",
  icon: Upload,
  keywords: "cartola excel csv",
};
export const CUSTOM_FIELDS: NavItem = {
  to: "/custom-fields",
  key: "nav.customFields",
  icon: SlidersHorizontal,
};
export const CATEGORIES: NavItem = {
  to: "/categories",
  key: "nav.categories",
  icon: Tags,
  keywords: "categorias etiquetas icono",
};
export const TEMPLATES: NavItem = { to: "/templates", key: "nav.templates", icon: CopyPlus };
export const INSTALLMENTS: NavItem = {
  to: "/installments",
  key: "installments.title",
  icon: CreditCard,
};
export const DEBTS: NavItem = { to: "/debts", key: "debts.title", icon: HandCoins };
export const RECURRING: NavItem = {
  to: "/recurring",
  key: "recurring.title",
  icon: Repeat,
  keywords: "suscripciones subscriptions",
};
export const SAVINGS: NavItem = { to: "/savings", key: "savings.title", icon: PiggyBank };
/** Novedades (spec 038): not a section of the person's money, so it sits by the profile, with a
 * dot while there is a deploy the account hasn't seen. */
export const WHATS_NEW: NavItem = { to: "/whats-new", key: "nav.whatsNew", icon: Sparkles };
export const SUPPORT: NavItem = { to: "/support", key: "nav.support", icon: LifeBuoy };
/** "Cómo usar mifik" (spec 043): the usage guide. */
export const HELP: NavItem = { to: "/help", key: "nav.help", icon: CircleHelp };
export const PROFILE: NavItem = { to: "/profile", key: "profile.title", icon: UserRound };
export const EXCHANGE_RATES: NavItem = {
  to: "/exchange-rates",
  key: "nav.exchangeRates",
  icon: CircleDollarSign,
  keywords: "dolar dollar uf usd clf",
};

export interface NavGroup {
  key: string;
  items: NavItem[];
}

/** Grouped by what each section IS for the user: their money, what they've committed to, their
 * goals, the economic indicators (reference data, not theirs), and settings. Importar and
 * Plantillas are things you DO, not places you go: they live in "Nuevo" and the palette
 * (Plantillas also keeps its management page, reached from there). */
export const GROUPS: NavGroup[] = [
  { key: "nav.groups.money", items: [ACCOUNTS, MOVEMENTS] },
  { key: "nav.groups.commitments", items: [INSTALLMENTS, DEBTS, RECURRING] },
  { key: "nav.groups.goals", items: [SAVINGS] },
  { key: "nav.groups.indicators", items: [EXCHANGE_RATES] },
  { key: "nav.groups.settings", items: [CATEGORIES, CUSTOM_FIELDS, TEMPLATES, IMPORT] },
];

/** Sections that can be pinned: every group item. */
export const PINNABLE: NavItem[] = GROUPS.flatMap((g) => g.items);

/** Every place the palette can go to, in navigation order. */
export const PALETTE_DESTINATIONS: NavItem[] = [
  PANEL,
  ...PINNABLE,
  PROFILE,
  HELP,
  SUPPORT,
  WHATS_NEW,
];

/** Phone: the tab bar's two destinations on each side of "+". */
export const TAB_ITEMS: NavItem[] = [PANEL, ACCOUNTS, MOVEMENTS];

/** Is `pathname` inside `item`'s section? */
export function isInSection(item: NavItem, pathname: string): boolean {
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

/** Lower case, no accents: "dólar" matches "dolar", "Cuotas" matches "cuo". */
export function normalizeQuery(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}
