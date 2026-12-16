import type { IconName } from "@/components/ui/icons";

// The app's main places. The sidebar shows all of them; the phone tab bar shows the ones marked tab
// (plus "More", which opens the full menu). Add new screens here so every agent's screen shows up the same way.
export type NavItem = { href: string; label: string; icon: IconName; tab?: boolean; title?: string };

export const NAV: NavItem[] = [
  { href: "/chat", label: "Chat", icon: "chat", tab: true },
  { href: "/today", label: "Today", icon: "today", tab: true },
  { href: "/horses", label: "Horses", icon: "horse", tab: true },
  { href: "/calendar", label: "Calendar", icon: "calendar", tab: true },
  { href: "/feed", label: "Feed", icon: "newsfeed" },
  { href: "/messages", label: "Messages", icon: "envelope" },
  { href: "/notifications", label: "Notifications", icon: "bell" },
  { href: "/results", label: "Results", icon: "ribbon" },
  { href: "/events", label: "Events", icon: "flag" },
  { href: "/auctions", label: "Auctions", icon: "gavel" },
  { href: "/uploads", label: "Uploads", icon: "doc" },
  { href: "/needs-you", label: "Needs you", icon: "bell" },
  { href: "/sires", label: "Sires", icon: "database" },
  { href: "/claims", label: "My claims", icon: "flag" },
  { href: "/learn", label: "Learn", icon: "book" },
  { href: "/barn", label: "Barn care", icon: "farm" },
  { href: "/health", label: "Health tools", icon: "shield" },
  { href: "/money", label: "Money", icon: "database" },
  { href: "/vet", label: "Vet practice", icon: "shield" },
  { href: "/areas", label: "All areas", icon: "areas" },
  { href: "/reminders", label: "Reminders", icon: "bell" },
  { href: "/goals", label: "Goals", icon: "trophy" },
  { href: "/community", label: "Community", icon: "heart" },
  { href: "/racing", label: "Race picks", icon: "flag" },
  { href: "/stock", label: "Cattle and stock", icon: "farm" },
  { href: "/profiles", label: "Profiles", icon: "profiles" },
  { href: "/directory", label: "Business directory", icon: "farm" },
  { href: "/invite", label: "Invite", icon: "invite" },
];

// Top-bar titles for places that are not in the main list.
const EXTRA_TITLES: [string, string][] = [
  ["/barn/team", "Barn team"],
  ["/barn/billing", "Barn billing"],
  ["/money/bills", "Bills"],
  ["/account", "Your profile"],
  ["/care", "Health and schedule"],
  ["/records", "Horses"],
  ["/admin", "Admin"],
  ["/members", "Member"],
  ["/safety", "Reports and blocks"],
  ["/support", "Help and support"],
  ["/plans", "Plans"],
  ["/add-results", "Add results"],
  ["/audit", "Audit queue"],
  ["/producer", "Producer"],
  ["/trust", "Record labels"],
  ["/arena", "Arena designer"],
  ["/lesson-horses", "Lesson horses"],
  ["/weather", "Weather"],
  ["/tools/ration", "Feed ration calculator"],
  ["/genetics", "Foal colors"],
  ["/settings", "Settings"],
  ["/business", "HorseGPT for your business"],
];

export function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

export function titleFor(path: string) {
  const hit = NAV.find((n) => isActive(path, n.href));
  if (hit) return hit.title ?? hit.label;
  return EXTRA_TITLES.find(([p]) => isActive(path, p))?.[1] ?? "HorseGPT";
}
