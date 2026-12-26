import type { IconName } from "@core/ui/icons";
import type { AppTone } from "../domain/types";

/** The pictures an app can have. Admin and the app maker pick from these; the database holds the name. */
export const APP_ICONS: readonly IconName[] = [
  "appsGrid", "sparkles", "horse", "farm", "today", "calendar", "clock", "gauge", "shield", "heart", "dna", "trophy", "ribbon", "ticket", "flag",
  "map", "pin", "globe", "sun", "newsfeed", "chat", "envelope", "profiles", "user", "invite", "wallet", "gavel", "database", "doc", "file", "book",
  "video", "camera", "photo", "ruler", "eye", "bell", "lock", "settings", "help", "menu", "star", "link", "search", "qr", "check",
];

export const TONES: readonly { tone: AppTone; label: string }[] = [
  { tone: "teal", label: "Teal" }, { tone: "gold", label: "Gold" }, { tone: "cream", label: "Cream" }, { tone: "ink", label: "Black" },
];

const TONE_CLASS: Readonly<Record<AppTone, string>> = {
  teal: "bg-teal text-white border-teal",
  gold: "bg-gold text-ink border-gold-line",
  cream: "bg-side text-teal border-line",
  ink: "bg-ink text-white border-ink",
};

export const CATEGORY_ORDER: readonly string[] = ["AI & Search", "Horses", "Barn & Care", "Events", "Community", "Business", "Tools", "Account", "Admin"];
/** The kinds a member-made app can be. Account and Admin are kept for HorseGPT's own apps. */
export const MADE_CATEGORIES: readonly string[] = CATEGORY_ORDER.filter((c) => c !== "Account" && c !== "Admin");

const KNOWN = new Set<string>(APP_ICONS);
export const iconNamed = (name: string): IconName => (KNOWN.has(name) ? (name as IconName) : "areas");
export const toneClass = (tone: AppTone): string => TONE_CLASS[tone] ?? TONE_CLASS.teal;
