import { support } from "@finance/contracts";

/**
 * Where in the app something happened, as a tree the person picks from (specs/042): the screens of
 * the app and the parts of each where something can go wrong. A node's value is its path of keys —
 * `/accounts/detail/billing/pay` — which is what the message stores as its "section" (the
 * contract's rule: lower-case words, no digits). Labels: `support.areas.<keys joined by _>`.
 */
export interface AppArea {
  key: string;
  children?: AppArea[];
}

const leaf = (...keys: string[]): AppArea[] => keys.map((key) => ({ key }));

export const APP_AREAS: AppArea[] = [
  {
    key: "dashboard",
    children: leaf("net-worth", "attention", "month", "spending", "upcoming", "wallet"),
  },
  {
    key: "accounts",
    children: [
      ...leaf("list", "create"),
      {
        key: "detail",
        children: [
          ...leaf("movements"),
          { key: "billing", children: leaf("generate", "pay", "dates", "transfer") },
          ...leaf("cards", "edit", "delete"),
        ],
      },
    ],
  },
  {
    key: "transactions",
    children: leaf("list", "form", "transfers", "attachments", "select", "shortcuts"),
  },
  { key: "import", children: leaf("statement", "template") },
  { key: "installments", children: leaf("list", "form", "pay") },
  { key: "debts", children: leaf("list", "form", "pay") },
  { key: "recurring", children: leaf("list", "form") },
  { key: "savings", children: leaf("goals", "entries", "close") },
  { key: "exchange-rates" },
  { key: "custom-fields" },
  { key: "templates" },
  {
    key: "profile",
    children: [
      ...leaf("summary", "personal"),
      { key: "security", children: leaf("password", "two-factor", "passkeys", "sessions") },
      ...leaf("preferences", "privacy"),
    ],
  },
  { key: "whats-new" },
  { key: "other" },
];

/** The i18n key of a node's label, from its path (`/accounts/detail` →
 * `support.areas.accounts_detail`): flat, since a parent and its children each have a label. */
export function areaLabelKey(path: string): string {
  return `support.areas.${path.split("/").filter(Boolean).join("_")}`;
}

/** The nodes from the root to `path`, or null when it isn't a node of the tree. */
export function areaTrail(path: string): AppArea[] | null {
  const keys = path.split("/").filter(Boolean);
  const trail: AppArea[] = [];
  let level: AppArea[] | undefined = APP_AREAS;
  for (const key of keys) {
    const node: AppArea | undefined = level?.find((a) => a.key === key);
    if (!node) return null;
    trail.push(node);
    level = node.children;
  }
  return trail.length > 0 ? trail : null;
}

/** Each node's own label: its path's label key relative to the trail so far. */
export function trailPaths(path: string): string[] {
  const keys = path.split("/").filter(Boolean);
  return keys.map((_, i) => `/${keys.slice(0, i + 1).join("/")}`);
}

// Routes of the app → the area they show. The first that matches wins, so specific ones first.
const ROUTE_AREAS: [RegExp, string][] = [
  [/^\/accounts\/:id\/edit/, "/accounts/detail/edit"],
  [/^\/accounts\/:id/, "/accounts/detail"],
  [/^\/accounts/, "/accounts/list"],
  [/^\/transactions/, "/transactions/list"],
  [/^\/import/, "/import"],
  [/^\/installments/, "/installments/list"],
  [/^\/debts/, "/debts/list"],
  [/^\/recurring/, "/recurring/list"],
  [/^\/savings/, "/savings/goals"],
  [/^\/exchange-rates/, "/exchange-rates"],
  [/^\/custom-fields/, "/custom-fields"],
  [/^\/templates/, "/templates"],
  [/^\/profile\/personal/, "/profile/personal"],
  [/^\/profile\/security/, "/profile/security"],
  [/^\/profile\/preferences/, "/profile/preferences"],
  [/^\/profile\/privacy/, "/profile/privacy"],
  [/^\/profile/, "/profile/summary"],
  [/^\/whats-new/, "/whats-new"],
  [/^\/$/, "/dashboard"],
];

/**
 * The area a route (as `sectionOf` gives it, ids as `:id`) belongs to — the tree's starting
 * selection. A section that is already a node of the tree is kept; anything else is "Otra parte".
 */
export function areaForSection(section: string): string {
  if (areaTrail(section)) return section;
  for (const [pattern, area] of ROUTE_AREAS) if (pattern.test(section)) return area;
  return "/other";
}

/** Every node path of the tree passes the contract's rule for "section" (pinned by a test). */
export function allAreaPaths(): string[] {
  const out: string[] = [];
  const walk = (nodes: AppArea[], prefix: string) => {
    for (const n of nodes) {
      const path = `${prefix}/${n.key}`;
      out.push(path);
      if (n.children) walk(n.children, path);
    }
  };
  walk(APP_AREAS, "");
  return out;
}

export const isValidSection = (path: string) =>
  path.length <= 120 && support.SUPPORT_SECTION_PATTERN.test(path);
