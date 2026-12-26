import type { IconName } from "@core/ui/icons";

// The app's main places. The sidebar shows all of them; the phone tab bar shows the 5 primary thumb slots
// (Feed, Horses, Center AI, Cash, Apps Dock). Add new screens here so every agent's screen shows up the same way.
export type NavItem = { href: string; label: string; icon: IconName; tab?: boolean; title?: string; pro?: boolean; badge?: "unread" };
export type NavGroup = { key: string; label: string; items: NavItem[] };

// Every label here is the page's own title (its <h1>), so the menu and the page always say the same thing.
// tests/unit/nav.test.mjs checks this.
export const NAV_GROUPS: NavGroup[] = [
  { key: "today", label: "Today", items: [
    { href: "/chat", label: "Chat", icon: "chat", tab: true },
    { href: "/today", label: "Today", icon: "today", tab: true },
    { href: "/calendar", label: "Calendar", icon: "calendar", tab: true },
    { href: "/reminders", label: "Reminders", icon: "bell" },
    { href: "/needs-you", label: "Invites and requests", icon: "bell" },
    { href: "/notifications", label: "Notifications", icon: "bell", badge: "unread" },
    { href: "/messages", label: "Messages", icon: "envelope" },
  ] },
  { key: "barn", label: "My horses and barn", items: [
    { href: "/horses", label: "Horses", icon: "horse", tab: true },
    { href: "/barn", label: "Barn care", icon: "farm" },
    { href: "/health", label: "Health tools", icon: "shield" },
    { href: "/ride", label: "Riding and training", icon: "horse" },
    { href: "/goals", label: "Goals", icon: "trophy" },
    { href: "/video", label: "Video and photo AI", icon: "video" },
    { href: "/coaching", label: "Coaching", icon: "chat" },
    { href: "/money", label: "Money", icon: "database" },
    { href: "/stock", label: "Cattle and stock", icon: "farm" },
    { href: "/uploads", label: "Uploads", icon: "doc" },
    { href: "/claims", label: "My claims", icon: "flag" },
    { href: "/vet", label: "Vet practice", icon: "shield", pro: true },
  ] },
  { key: "events", label: "Results and events", items: [
    { href: "/results", label: "Results", icon: "ribbon" },
    { href: "/events", label: "Events", icon: "flag" },
    { href: "/event", label: "Event visits and live", icon: "video" },
    { href: "/fan", label: "Fan games", icon: "ribbon" },
    { href: "/race-picks", label: "Race picks", icon: "flag" },
  ] },
  { key: "market", label: "Breeding and market", items: [
    { href: "/breeding", label: "Breeding", icon: "heart" },
    { href: "/stallions", label: "Stallions", icon: "horse" },
    { href: "/sires", label: "Find a sire", icon: "database" },
    { href: "/incentives", label: "Incentive programs", icon: "ribbon" },
    { href: "/sales", label: "Sale results", icon: "database" },
    { href: "/market", label: "Marketplace", icon: "farm" },
    { href: "/auctions", label: "Online auctions", icon: "clock" },
  ] },
  { key: "community", label: "Community", items: [
    { href: "/feed", label: "Feed", icon: "newsfeed" },
    { href: "/people", label: "Find people", icon: "user" },
    { href: "/groups", label: "Groups", icon: "profiles" },
    { href: "/community", label: "Community", icon: "heart" },
    { href: "/directory", label: "Find a pro", icon: "profiles" },
    { href: "/businesses", label: "Business directory", icon: "farm" },
    { href: "/profiles", label: "Farms, riders and businesses", icon: "profiles" },
    { href: "/horse", label: "Horses and people", icon: "horse" },
    { href: "/jobs", label: "Horse jobs", icon: "doc" },
    { href: "/invite", label: "Invite someone", icon: "invite" },
  ] },
  { key: "learn", label: "Learn and tools", items: [
    { href: "/learn", label: "Learn", icon: "help" },
    { href: "/wiki", label: "Horse wiki", icon: "book" },
    { href: "/news", label: "News", icon: "newsfeed" },
    { href: "/rules", label: "Rules", icon: "doc" },
    { href: "/tools", label: "Tools", icon: "settings" },
    { href: "/travel", label: "Travel and hauling", icon: "pin" },
  ] },
  { key: "account", label: "More", items: [
    { href: "/areas", label: "All areas", icon: "areas" },
    { href: "/event/tickets", label: "My tickets", icon: "ticket" },
    { href: "/search", label: "Search", icon: "search" },
    { href: "/account/card", label: "My member card", icon: "qr" },
    { href: "/apps", label: "Apps", icon: "areas" },
  ] },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

// Top-bar titles for places that are not in the main list.
const EXTRA_TITLES: [string, string][] = [
  ["/wallet", "Cash"],
  ["/barn/team", "Barn team"],
  ["/barn/billing", "Barn billing"],
  ["/barn/horses", "Care sheets"],
  ["/barn/turnout", "Turnout"],
  ["/barn/whiteboard", "Whiteboard"],
  ["/barn/walk", "Barn walk"],
  ["/barn/tools", "All barn tools"],
  ["/barn/find", "Search the barn"],
  ["/barn/repairs", "Repairs"],
  ["/barn/machines", "Tools and machines"],
  ["/barn/orders", "Orders"],
  ["/barn/fields", "Field work"],
  ["/barn/locations", "Locations"],
  ["/barn/emergency", "Emergency sheet"],
  ["/barn/requests", "Requests"],
  ["/barn/charges", "Extra charges"],
  ["/barn/bookings", "Book a time"],
  ["/barn/reports", "Barn reports"],
  ["/barn/settings", "Barn settings"],
  ["/barn/tablet", "Barn tablet"],
  ["/barn/kids", "Kids' chores"],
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
  // Longest match wins, so /event/tickets is "My tickets", not the /event page's title.
  const named: [string, string][] = [...NAV.map((n): [string, string] => [n.href, n.title ?? n.label]), ...EXTRA_TITLES];
  return named.filter(([p]) => isActive(path, p)).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? "HorseGPT";
}
