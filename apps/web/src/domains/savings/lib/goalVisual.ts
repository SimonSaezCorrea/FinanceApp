import {
  Backpack,
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Camera,
  Car,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  Home,
  Laptop,
  type LucideIcon,
  Music,
  PiggyBank,
  Plane,
  Shield,
  ShoppingBag,
  Sparkles,
  TreePalm,
  Umbrella,
  Wrench,
} from "lucide-react";

import type { savings } from "@finance/contracts";

/** Every icon a goal can be given, by its contract key — the picker shows them in this order. */
export const GOAL_ICONS: Record<savings.SavingsGoalIcon, LucideIcon> = {
  home: Home,
  shield: Shield,
  plane: Plane,
  laptop: Laptop,
  "graduation-cap": GraduationCap,
  car: Car,
  gift: Gift,
  heart: Heart,
  backpack: Backpack,
  "shopping-bag": ShoppingBag,
  sparkles: Sparkles,
  "piggy-bank": PiggyBank,
  umbrella: Umbrella,
  bike: Bike,
  camera: Camera,
  music: Music,
  gamepad: Gamepad2,
  "book-open": BookOpen,
  briefcase: Briefcase,
  baby: Baby,
  palmtree: TreePalm,
  wrench: Wrench,
};
export const GOAL_ICON_KEYS = Object.keys(GOAL_ICONS) as savings.SavingsGoalIcon[];

/** What an untouched goal draws: a hash of its id over the original eleven, so goals that
 * never had an icon chosen paint exactly as before. */
const ICONS: LucideIcon[] = GOAL_ICON_KEYS.slice(0, 11).map((k) => GOAL_ICONS[k]);

/** The full `SavingsGoalColor` palette, in the fixed order the picker shows
 * them and the automatic hash rotates through — same design tokens the rest
 * of the app already themes with, never a one-off hex. */
export const GOAL_COLOR_TOKENS: savings.SavingsGoalColor[] = [
  "brand",
  "success",
  "accent",
  "warning",
  "destructive",
  "primary",
  "info",
  "muted-foreground",
];

function hashId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export interface GoalVisual {
  icon: LucideIcon;
  /** CSS `hsl(var(--x))` string, ready to use as a `color`/`backgroundColor`. */
  color: string;
  colorToken: savings.SavingsGoalColor;
}

/** `hsl(var(--x))` for a given palette token — shared by the picker's own
 * swatches and by `goalVisual` itself, so they can never draw from different
 * token names. */
export function colorForToken(token: savings.SavingsGoalColor): string {
  return `hsl(var(--${token}))`;
}

/**
 * Icon and color are the goal's own when the user picked them, otherwise a
 * stable hash of the goal id decides them — so a goal that has never been touched
 * paints exactly as it always did before this was choosable.
 */
export function goalVisual(
  goalId: string,
  color: savings.SavingsGoalColor | null,
  iconKey: savings.SavingsGoalIcon | null = null,
): GoalVisual {
  const hash = hashId(goalId);
  const icon = iconKey ? GOAL_ICONS[iconKey] : ICONS[hash % ICONS.length]!;
  const colorToken =
    color ?? GOAL_COLOR_TOKENS[Math.floor(hash / ICONS.length) % GOAL_COLOR_TOKENS.length]!;
  return { icon, color: colorForToken(colorToken), colorToken };
}
