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
  { href: "/people", label: "Find people", icon: "user" },
  { href: "/notifications", label: "Notifications", icon: "bell" },
  { href: "/groups", label: "Groups", icon: "profiles" },
  { href: "/learn", label: "Learn", icon: "help" },
  { href: "/news", label: "News", icon: "newsfeed" },
  { href: "/directory", label: "Find a vet or farrier", icon: "profiles", title: "Directory" },
  { href: "/jobs", label: "Jobs", icon: "doc" },
  { href: "/coaching", label: "Coaching", icon: "chat" },
  { href: "/fan", label: "Fan games", icon: "ribbon" },
  { href: "/wiki", label: "Horse wiki", icon: "book" },
  { href: "/results", label: "Results", icon: "ribbon" },
  { href: "/events", label: "Events", icon: "flag" },
  { href: "/event-auctions", label: "Event auctions", icon: "gavel" },
  { href: "/uploads", label: "Uploads", icon: "doc" },
  { href: "/ride", label: "Riding", icon: "horse", title: "Riding and training" },
  { href: "/video", label: "Video and photo AI", icon: "video" },
  { href: "/tools", label: "Tools", icon: "settings", title: "Tools and calculators" },
  { href: "/travel", label: "Travel", icon: "pin", title: "Travel and hauling" },
  { href: "/needs-you", label: "Needs you", icon: "bell" },
  { href: "/sires", label: "Sires", icon: "database" },
  { href: "/rules", label: "Rules", icon: "doc" },
  { href: "/market", label: "Market", icon: "farm" },
  { href: "/breeding", label: "Breeding", icon: "heart" },
  { href: "/horse", label: "Horses & people", icon: "horse", title: "Horses and people" },
  { href: "/stallions", label: "Stallions", icon: "horse" },
  { href: "/incentives", label: "Incentives", icon: "ribbon" },
  { href: "/sales", label: "Sale results", icon: "database" },
  { href: "/auctions", label: "Auctions", icon: "clock" },
  { href: "/claims", label: "My claims", icon: "flag" },
  { href: "/barn", label: "Barn care", icon: "farm" },
  { href: "/health", label: "Health tools", icon: "shield" },
  { href: "/money", label: "Money", icon: "database" },
  { href: "/vet", label: "Vet practice", icon: "shield" },
  { href: "/areas", label: "All areas", icon: "areas" },
  { href: "/reminders", label: "Reminders", icon: "bell" },
  { href: "/goals", label: "Goals", icon: "trophy" },
  { href: "/community", label: "Community", icon: "heart" },
  { href: "/race-picks", label: "Race picks", icon: "flag" },
  { href: "/event", label: "Event visits and live", icon: "video" },
  { href: "/stock", label: "Cattle and stock", icon: "farm" },
  { href: "/profiles", label: "Profiles", icon: "profiles" },
  { href: "/businesses", label: "Business directory", icon: "farm" },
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
  ["/tools/payout", "Payout calculator"],
  ["/trust", "Record labels"],
  ["/arena", "Arena designer"],
  ["/lesson-horses", "Lesson horses"],
  ["/weather", "Weather"],
  ["/tools/ration", "Feed ration calculator"],
  ["/genetics", "Foal colors"],
  ["/settings", "Settings"],
  ["/business", "HorseGPT for your business"],
  ["/standings", "Standings"],
  ["/racing", "Race records and sales"],
  ["/programs", "Incentives and futurities"],
  ["/barn-announcements", "Barn announcements"],
  ["/meet", "Meet horse people"],
  ["/services", "Services"],
  ["/sponsors", "Sponsors"],
  ["/person", "Horses and people"],
];

export function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

export function titleFor(path: string) {
  const hit = NAV.find((n) => isActive(path, n.href));
  if (hit) return hit.title ?? hit.label;
  return EXTRA_TITLES.find(([p]) => isActive(path, p))?.[1] ?? "HorseGPT";
}
