import type { IconName } from "@core/ui";
import type { SWITCHES } from "@core/policy/switches";

// Every barn screen in one list: the tabs, the "All barn tools" page and the page titles all read it.
export type Need = "any" | "team" | "edit" | "manage" | "money" | "owner";
export type BarnScreen = { key: string; href: string; label: string; about: string; icon: IconName; group: string; need?: Need; flag?: keyof typeof SWITCHES; tab?: boolean };

export const BARN_SCREENS: readonly BarnScreen[] = [
  { key: "home", href: "/barn", label: "Barn", about: "Today at the barn on one page.", icon: "farm", group: "Every day", tab: true },
  { key: "tools", href: "/barn/tools", label: "All barn tools", about: "Every barn screen in one list.", icon: "areas", group: "", tab: true },
  { key: "whiteboard", href: "/barn/whiteboard", label: "Whiteboard", about: "Who is on, what is left and what to watch for.", icon: "today", group: "Every day", need: "team", tab: true },
  { key: "horses", href: "/barn/horses", label: "Care sheets", about: "Where each horse is, what it wears and who does what.", icon: "horse", group: "Every day", tab: true },
  { key: "walk", href: "/barn/walk", label: "Walk the barn", about: "One horse at a time, stall by stall.", icon: "check", group: "Every day", need: "team" },
  { key: "checklists", href: "/barn/checklists", label: "Checklists", about: "Morning rounds, night check, show days.", icon: "check", group: "Every day", tab: true },
  { key: "feed", href: "/barn/feed", label: "Feed board", about: "What each horse eats, ticked as you go.", icon: "gauge", group: "Every day", tab: true },
  { key: "turnout", href: "/barn/turnout", label: "Turnout", about: "Who goes out, who is back in, who stays apart.", icon: "sun", group: "Every day", need: "team", tab: true },
  { key: "find", href: "/barn/find", label: "Search the barn", about: "Horses, people, areas, stock, tools and repairs.", icon: "search", group: "Every day", need: "team" },
  { key: "places", href: "/barn/places", label: "Stalls and pastures", about: "Your areas, the map and where each horse has been.", icon: "map", group: "The place", tab: true },
  { key: "locations", href: "/barn/locations", label: "Locations", about: "More than one place, linked ranches, splitting one.", icon: "pin", group: "The place", need: "team" },
  { key: "emergency", href: "/barn/emergency", label: "Emergency sheet", about: "Shut-offs, ways out and who to call. Print it.", icon: "alert", group: "The place", need: "team" },
  { key: "repairs", href: "/barn/repairs", label: "Repairs", about: "What is broken, who fixes it and what it cost.", icon: "settings", group: "The place", need: "team" },
  { key: "fields", href: "/barn/fields", label: "Field work", about: "Water turns, cutting, baling and spreading.", icon: "sun", group: "The place", need: "team", flag: "barn_field_work" },
  { key: "stock", href: "/barn/stock", label: "Stock", about: "Hay, feed and supplies, and how long they last.", icon: "database", group: "Things", tab: true },
  { key: "orders", href: "/barn/orders", label: "Orders", about: "What to buy, what is on the way.", icon: "doc", group: "Things", need: "team" },
  { key: "labels", href: "/print/barn-labels", label: "Labels to print", about: "A code for each bin, stall and machine.", icon: "qr", group: "Things", need: "team" },
  { key: "tack", href: "/barn/tack", label: "Tack", about: "Saddles, blankets and who borrowed what.", icon: "ribbon", group: "Things", tab: true },
  { key: "machines", href: "/barn/machines", label: "Tools and machines", about: "Service, serial numbers and where each one is.", icon: "gauge", group: "Things", need: "team" },
  { key: "team", href: "/barn/team", label: "Team and chores", about: "People, chores, shifts and hours.", icon: "profiles", group: "People", tab: true },
  { key: "kids", href: "/barn/kids", label: "Kids' chores", about: "Chores for kids, with fun points.", icon: "star", group: "People", flag: "barn_kid_chores" },
  { key: "tablet", href: "/barn/tablet", label: "Barn tablet", about: "Clock in on a shared tablet with a PIN.", icon: "clock", group: "People", need: "manage", flag: "barn_kiosk" },
  { key: "announcements", href: "/barn-announcements", label: "Announcements", about: "Tell everybody at the barn at once.", icon: "speaker", group: "People" },
  { key: "requests", href: "/barn/requests", label: "Requests", about: "What boarders ask for, and the answers.", icon: "envelope", group: "Boarders", flag: "barn_requests" },
  { key: "bookings", href: "/barn/bookings", label: "Bookings", about: "Arena, round pen and wash rack times.", icon: "calendar", group: "Boarders", flag: "barn_bookings" },
  { key: "charges", href: "/barn/charges", label: "Extra charges", about: "Extras waiting for the next bill.", icon: "wallet", group: "Boarders", need: "money" },
  { key: "billing", href: "/barn/billing", label: "Billing", about: "Monthly invoices and payments.", icon: "wallet", group: "Boarders", tab: true },
  { key: "clients", href: "/barn/clients", label: "Clients", about: "Who boards here and their horses.", icon: "user", group: "Boarders", tab: true },
  { key: "waivers", href: "/barn/waivers", label: "Waivers", about: "Signed papers in one place.", icon: "doc", group: "Boarders", tab: true },
  { key: "reports", href: "/barn/reports", label: "Reports", about: "Chores, hours, stock and repairs to read or download.", icon: "doc", group: "Running it", need: "team" },
  { key: "cameras", href: "/connect/cameras", label: "Cameras", about: "Look in on a stall or a gate.", icon: "camera", group: "Running it" },
  { key: "settings", href: "/barn/settings", label: "Barn settings", about: "House rules, clock-in circle, TVs and set up.", icon: "settings", group: "Running it", need: "team" },
];
export const screenOf = (key: string): BarnScreen | undefined => BARN_SCREENS.find((s) => s.key === key);
