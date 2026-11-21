type Slug = { es: string; en: string };
export declare const HELP_SLUGS: Record<
  | "dashboard"
  | "accounts"
  | "transactions"
  | "import"
  | "installments"
  | "debts"
  | "recurring"
  | "savings"
  | "exchange-rates"
  | "custom-fields"
  | "templates"
  | "profile"
  | "support",
  Slug
>;
export declare const HELP_INDEX_SLUG: Slug;
export declare function helpSitemapPairs(): Slug[];
