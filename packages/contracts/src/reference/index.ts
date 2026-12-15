import { z } from "zod";

import { accountType } from "../common/account-type";
import { rowId } from "../common/row-id";

/** Reference data contracts: countries, financial institutions, currencies (ISO 4217),
 * movement categories. Global, read-only. */

/** National identity document vocabulary — which types a country supports is data (see
 * `Country.identifierTypes` below), not fixed per value; a country may support more than one. */
export const identifierTypeSchema = z.enum(["RUT", "DNI", "PASSPORT", "OTHER"]);
export type IdentifierType = z.infer<typeof identifierTypeSchema>;

export const countrySchema = z.object({
  id: rowId,
  /** ISO 3166-1 alpha-2 (e.g. "CL"). */
  alpha2: z.string(),
  /** ISO 3166-1 alpha-3 (e.g. "CHL"). */
  alpha3: z.string(),
  /** ISO 3166-1 numeric (e.g. "152"). */
  numeric: z.string(),
  name: z.string(),
  /** National identity document types this country supports, primary one first. */
  identifierTypes: z.array(identifierTypeSchema),
  /** International calling code with leading "+" (e.g. "+56"), or null if not seeded. Used to
   * prefix phone numbers so the user never has to type it. */
  callingCode: z.string().nullable(),
});
export type Country = z.infer<typeof countrySchema>;

/** Bank sub-category (only meaningful for `kind = BANK`). */
export const bankCategory = z.enum(["ESTABLISHED", "FOREIGN_BRANCH", "STATE"]);
export type BankCategory = z.infer<typeof bankCategory>;

/** What the entity IS in regulatory terms — never what it sells (that is
 * `accountTypes`): a non-bank issuer may hold the prepaid licence, the credit-card
 * one, or both, and a cooperative takes deposits without being a bank. */
export const institutionKind = z.enum([
  "BANK",
  "NON_BANK_ISSUER",
  "COOPERATIVE",
  "PAYMENT_PROVIDER",
  /** Administradora general de fondos / corredora: administra dinero de terceros
   * invertido en fondos o instrumentos, sin captar depósitos ni emitir medios de
   * pago. Su único producto es la cuenta de inversión. */
  "FUND_MANAGER",
]);
export type InstitutionKind = z.infer<typeof institutionKind>;

/** A financial institution: a bank or a non-bank card issuer. */
export const institutionSchema = z.object({
  id: rowId,
  countryId: rowId,
  kind: institutionKind,
  /** Institutional/regulator code (SBIF/CMF for banks; código institucional for issuers). */
  code: z.string(),
  /** COMMERCIAL name — what the user recognises. The registry's legal name is
   * `legalName`: nobody looks for "Compañía Emisora de Medios de Pago Digitales
   * S.A." when topping up their Copec Pay. */
  name: z.string(),
  /** Registered legal name, when it differs from the commercial one. Searchable,
   * never the label. */
  legalName: z.string().nullable(),
  /** Bank sub-category; null for non-bank issuers. */
  category: bankCategory.nullable(),
  brands: z.array(z.string()),
  notes: z.string().nullable(),
  /** Whether it sells to individuals. Corporate-only entities stay listed but the
   * pickers hide them by default (`?retailFacing=true`). */
  retailFacing: z.boolean(),
  /**
   * Which account products this institution offers, its flagship one first —
   * data, not something derivable from `kind`: Tenpo is a NON_BANK_ISSUER that
   * offers PREPAID today and may offer CHECKING tomorrow, and a foreign branch
   * is a BANK with a much narrower catalogue than a local one.
   *
   * An EMPTY list means "not catalogued yet", never "offers nothing" — the
   * institution is then shown for every account type (see `accountType` below).
   */
  accountTypes: z.array(accountType),
});
export type Institution = z.infer<typeof institutionSchema>;

export const currencySchema = z.object({
  id: rowId,
  /** ISO 4217 alpha code (e.g. "CLP"). */
  code: z.string(),
  /** ISO 4217 numeric code (e.g. "152"). */
  numeric: z.string(),
  name: z.string(),
  /** Display symbol ("$", "UF", "S/", "€"…), `null` when this currency has
   * none at all. Stored rather than derived so the app isn't limited to the
   * handful of currencies `Intl.NumberFormat` happens to resolve under the
   * UI's own locale — see the column's own doc comment in `schema.prisma`. */
  symbol: z.string().nullable(),
});
export type Currency = z.infer<typeof currencySchema>;

/**
 * Which movement type a category applies to. `BOTH` covers the ones that make
 * sense either way (a gift given or received, "otros").
 */
export * from "./catalogue-names";
export const categoryKind = z.enum(["EXPENSE", "INCOME", "BOTH"]);
export type CategoryKind = z.infer<typeof categoryKind>;

/**
 * A movement category from the GLOBAL catalogue — the same rows for every user
 * (user-defined categories are deferred, see `docs/PENDING.md`). The API never
 * returns its display name: `code` is a stable key the web resolves to
 * `categories.<code>` in es/en, and to an icon.
 *
 * `isSystem` rows are assigned by the server itself (a savings contribution, a
 * statement payment, …) and are never offered in a picker — choosing "Pago
 * facturación" by hand for a random expense would describe something that
 * didn't happen.
 */
export const categorySchema = z.object({
  id: rowId,
  /** Catalogue key; `null` on a person's own category (specs/044), which carries `name`. */
  code: z.string().nullable(),
  kind: categoryKind,
  isSystem: z.boolean(),
  sortOrder: z.number().int(),
  /** A person's own category: its name as they wrote it (never translated). */
  name: z.string().nullable().optional(),
  icon: z.string().nullable().optional(),
  isCustom: z.boolean().optional(),
  /** Catalogue only: this person hid it from the pickers. */
  hidden: z.boolean().optional(),
  /** Catalogue only: this person changed the type it serves (`kind` is the effective one). */
  kindOverridden: z.boolean().optional(),
  /** How many movements, plans, series and templates use it. */
  usageCount: z.number().int().optional(),
});
export type Category = z.infer<typeof categorySchema>;

/** Max categories one person can create. */
export const CUSTOM_CATEGORY_LIMIT = 10;
export const CUSTOM_CATEGORY_NAME_MAX = 30;

/** Icons a person can give their own category (specs/044); the web maps each key to a Lucide icon. */
export const CATEGORY_ICONS = [
  "home",
  "shield",
  "plane",
  "laptop",
  "graduation-cap",
  "car",
  "gift",
  "heart",
  "backpack",
  "shopping-bag",
  "sparkles",
  "piggy-bank",
  "umbrella",
  "bike",
  "camera",
  "music",
  "gamepad",
  "book-open",
  "briefcase",
  "baby",
  "palmtree",
  "wrench",
  "utensils",
  "coffee",
  "shopping-cart",
  "fuel",
  "bus",
  "train",
  "pill",
  "stethoscope",
  "dumbbell",
  "paw-print",
  "shirt",
  "scissors",
  "phone",
  "wifi",
  "zap",
  "droplets",
  "tv",
  "film",
  "beer",
  "pizza",
  "gem",
  "hammer",
  "sofa",
  "flower",
  "landmark",
  "receipt",
  "wallet",
  "hand-coins",
  "trending-up",
  "percent",
  "users",
  "dog",
  "cat",
  "fish",
  "tent",
  "ticket",
  "palette",
  "star",
  "bed",
  "bed-double",
  "bath",
  "shower-head",
  "lamp",
  "lightbulb",
  "plug",
  "fan",
  "heater",
  "air-vent",
  "refrigerator",
  "microwave",
  "washing-machine",
  "armchair",
  "door-open",
  "key-round",
  "lock",
  "paint-roller",
  "paintbrush",
  "ruler",
  "drill",
  "shovel",
  "trash",
  "recycle",
  "building",
  "building-office",
  "warehouse",
  "fence",
  "brick-wall",
  "house-plus",
  "cooking-pot",
  "spray-can",
  "bubbles",
  "apple",
  "banana",
  "cherry",
  "grape",
  "citrus",
  "carrot",
  "salad",
  "sandwich",
  "hamburger",
  "drumstick",
  "beef",
  "egg",
  "egg-fried",
  "fish-food",
  "soup",
  "ham",
  "croissant",
  "cake",
  "cake-slice",
  "cookie",
  "candy",
  "ice-cream",
  "popcorn",
  "wine",
  "martini",
  "glass-water",
  "cup-soda",
  "milk",
  "beer-off",
  "chef-hat",
  "store",
  "shopping-basket",
  "wheat",
  "nut",
  "vegan",
  "bean",
  "car-front",
  "car-taxi-front",
  "truck",
  "bus-front",
  "tram-front",
  "train-track",
  "ship",
  "sailboat",
  "anchor",
  "rocket",
  "helicopter",
  "plane-takeoff",
  "plane-landing",
  "scooter",
  "parking",
  "parking-square",
  "traffic-cone",
  "map",
  "map-pin",
  "compass",
  "navigation",
  "route",
  "luggage",
  "car-battery",
  "cog",
  "gauge",
  "siren",
  "milestone",
  "ev-station",
  "heart-pulse",
  "activity",
  "syringe",
  "thermometer",
  "bandage",
  "cross",
  "hospital",
  "ambulance",
  "tooth",
  "eye",
  "glasses",
  "ear",
  "brain",
  "bone",
  "microscope",
  "test-tube",
  "dna",
  "hand-heart",
  "footprints",
  "medal",
  "trophy",
  "swords",
  "volleyball",
  "goal",
  "trees",
  "mountain",
  "waves",
  "yoga",
  "sun-medium",
  "moon",
  "bed-health",
  "spa",
  "razor",
  "droplet",
  "banknote",
  "coins",
  "circle-dollar-sign",
  "dollar-sign",
  "euro",
  "bitcoin",
  "credit-card",
  "badge-dollar-sign",
  "badge-percent",
  "trending-down",
  "chart-line",
  "chart-pie",
  "chart-bar",
  "calculator",
  "scale",
  "safe",
  "hand-heart-money",
  "handshake",
  "file-text",
  "file-signature",
  "stamp",
  "scroll-text",
  "clipboard-list",
  "calendar",
  "calendar-clock",
  "hourglass",
  "infinity",
  "repeat",
  "banknote-arrow-up",
  "banknote-arrow-down",
  "tag-money",
  "tags",
  "ticket-percent",
  "award",
  "crown",
  "package",
  "package-open",
  "box",
  "boxes",
  "truck-delivery",
  "barcode",
  "qr-code",
  "hat",
  "watch",
  "gem-ring",
  "sparkle",
  "perfume",
  "lipstick",
  "mirror",
  "guitar",
  "piano",
  "drum",
  "mic",
  "mic-vocal",
  "headphones",
  "speaker",
  "radio",
  "disc",
  "play",
  "video",
  "clapper",
  "dices",
  "puzzle",
  "joystick",
  "gamepad-controller",
  "swords-games",
  "ghost",
  "party-popper",
  "sticker",
  "pen-tool",
  "pencil",
  "book",
  "library",
  "newspaper",
  "bookmark",
  "telescope",
  "binoculars",
  "map-trifold",
  "castle",
  "church",
  "tent-camp",
  "flame",
  "ski",
  "sun",
  "cloud-sun",
  "monitor",
  "tablet",
  "keyboard",
  "mouse",
  "printer",
  "server",
  "cloud",
  "database",
  "hard-drive",
  "usb",
  "cpu",
  "battery",
  "bluetooth",
  "router",
  "globe",
  "mail",
  "message-square",
  "phone-call",
  "satellite-dish",
  "tv-minimal",
  "app-window",
  "code",
  "terminal",
  "bot",
  "shield-check",
  "fingerprint",
  "webcam",
  "scan",
  "lamp-desk",
  "plug-zap",
  "wifi-off",
  "user",
  "user-round",
  "users-round",
  "contact",
  "heart-handshake",
  "blocks",
  "toy-brick",
  "rabbit",
  "bird",
  "turtle",
  "squirrel",
  "rat",
  "bug",
  "snail",
  "feather",
  "sprout",
  "leaf",
  "tree-pine",
  "tree-deciduous",
  "clover",
  "briefcase-business",
  "presentation",
  "clipboard",
  "notebook",
  "notebook-pen",
  "pen",
  "paperclip",
  "folder",
  "archive",
  "inbox",
  "school",
  "languages",
  "book-a",
  "book-marked",
  "atom",
  "pencil-ruler",
  "id-card",
  "badge-check",
  "scale-law",
  "factory",
  "tractor",
  "construction",
  "target",
  "flag",
  "megaphone",
  "send",
] as const;
export const categoryIcon = z.enum(CATEGORY_ICONS);
export type CategoryIcon = z.infer<typeof categoryIcon>;

/** Two category names are the same when this is equal: lower-cased, no accents, spaces collapsed. */
export function normalizeCategoryName(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
}

const categoryName = z
  .string()
  .transform((v) => v.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(CUSTOM_CATEGORY_NAME_MAX));

export const createCategorySchema = z.object({
  name: categoryName,
  icon: categoryIcon,
  kind: categoryKind,
});
export type CreateCategory = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .object({ name: categoryName, icon: categoryIcon, kind: categoryKind })
  .partial()
  .strict();
export type UpdateCategory = z.infer<typeof updateCategorySchema>;

/** Per-person settings over a catalogue category; `kind: null` goes back to the catalogue's. */
export const updateCategoryPreferenceSchema = z
  .object({ hidden: z.boolean(), kind: categoryKind.nullable() })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export type UpdateCategoryPreference = z.infer<typeof updateCategoryPreferenceSchema>;

/** `replaceWith`: another category for what used the deleted one, or `null` to leave it without. */
export const removeCategorySchema = z.object({ replaceWith: rowId.nullable() });
export type RemoveCategory = z.infer<typeof removeCategorySchema>;

export const categoryDeletionImpactSchema = z.object({
  transactions: z.number().int(),
  installmentPlans: z.number().int(),
  recurring: z.number().int(),
  templates: z.number().int(),
  hasExpense: z.boolean(),
  hasIncome: z.boolean(),
});
export type CategoryDeletionImpact = z.infer<typeof categoryDeletionImpactSchema>;

/** Codes of the categories the server assigns on its own (`isSystem: true`). */
export const SYSTEM_CATEGORY = {
  SAVINGS: "SAVINGS",
  DEBTS: "DEBTS",
  INTEREST: "INTEREST",
  STATEMENT_PAYMENT: "STATEMENT_PAYMENT",
  CARD_PREPAYMENT: "CARD_PREPAYMENT",
  CURRENCY_TRANSFER: "CURRENCY_TRANSFER",
} as const;
export type SystemCategoryCode = (typeof SYSTEM_CATEGORY)[keyof typeof SYSTEM_CATEGORY];

/**
 * Whether a user may pick `category` for a movement of `type`. The API's
 * validation and the web's pickers both call this, so they can't disagree.
 * `type` omitted (a transfer, which is neither) accepts any category. Automatic
 * (system) categories are pickable like any other.
 */
export function isCategorySelectable(
  category: Pick<Category, "kind" | "isSystem">,
  type?: "INCOME" | "EXPENSE",
): boolean {
  if (!type || category.kind === "BOTH") return true;
  return category.kind === type;
}

/**
 * Institution list filters: by country ISO alpha-2, kind and/or the account
 * product on offer (`?country=CL&kind=BANK&accountType=PREPAID`).
 *
 * `accountType` is deliberately PERMISSIVE: an institution with no catalogued
 * products passes every filter. A reference catalogue always lags reality, so a
 * missing row must never make a real bank disappear from the picker.
 */
export const institutionFiltersSchema = z.object({
  country: z.string().trim().length(2).optional(),
  kind: institutionKind.optional(),
  accountType: accountType.optional(),
  /** `true` drops the corporate-only entities from the list. */
  retailFacing: z.coerce.boolean().optional(),
});
export type InstitutionFilters = z.infer<typeof institutionFiltersSchema>;
