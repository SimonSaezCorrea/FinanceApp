import {
  Bell,
  FileCheck,
  LifeBuoy,
  LockKeyhole,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  type LucideIcon,
} from "lucide-react";

/** The profile's sections (specs/029). Each one is a route under `/profile`; the summary is the
 * index. Adding a section is one entry here plus its child route — nothing else is laid out by
 * hand (FR-007). */
export type ProfileSectionKey = "summary" | "personal" | "security" | "preferences" | "privacy";

export type ProfileSectionGroup = "account" | "app" | "privacy";

export interface ProfileSection {
  key: ProfileSectionKey;
  /** Relative to `/profile`; `""` is the index. */
  path: string;
  group: ProfileSectionGroup;
  icon: LucideIcon;
}

export const PROFILE_SECTIONS: readonly ProfileSection[] = [
  { key: "summary", path: "", group: "account", icon: ShieldCheck },
  { key: "personal", path: "personal", group: "account", icon: UserRound },
  { key: "security", path: "security", group: "account", icon: LockKeyhole },
  { key: "preferences", path: "preferences", group: "app", icon: SlidersHorizontal },
  { key: "privacy", path: "privacy", group: "privacy", icon: FileCheck },
];

export const PROFILE_GROUPS: readonly ProfileSectionGroup[] = ["account", "app", "privacy"];

/** Sections that don't exist yet, listed in their group as "Próximamente": a row, never a link,
 * so nobody opens an empty screen. Each one says where it will live once it's built. */
export const PROFILE_COMING_SOON: readonly {
  key: "notifications";
  group: ProfileSectionGroup;
  icon: LucideIcon;
}[] = [{ key: "notifications", group: "app", icon: Bell }];

/** Rows in a group that open another part of the app, not a profile section (specs/042: "Ayuda y
 * sugerencias" sits in App so it's reachable from Perfil too). */
export const PROFILE_LINKS: readonly {
  key: "support";
  group: ProfileSectionGroup;
  to: string;
  icon: LucideIcon;
}[] = [{ key: "support", group: "app", to: "/support", icon: LifeBuoy }];

/** Absolute address of a section. */
export function sectionHref(section: Pick<ProfileSection, "path">): string {
  return section.path ? `/profile/${section.path}` : "/profile";
}
