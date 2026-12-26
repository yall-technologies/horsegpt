// Which app each screen belongs to: the longest match wins. One list for "screens in this app", the notice on a switched-off app
// and counting opens. tests/unit/app-store-screens.test.mjs fails when a menu link or a signed-in page has no app.
const SCREENS: Readonly<Record<string, readonly string[]>> = {
  "chat-ai": ["/chat", "/wiki", "/ai"],
  "social-feed": ["/feed", "/posts", "/people", "/community", "/community/fundraisers", "/community/games", "/fund", "/meet", "/community/meet"],
  messages: ["/messages"],
  "my-horses": ["/horses", "/records", "/horse", "/claims", "/deal-papers", "/id", "/h", "/pay", "/book", "/trust"],
  "horse-health": ["/health", "/log", "/crew"],
  vetvault: ["/care"],
  "uploads-documents": ["/uploads", "/connect", "/connect/import"],
  "barn-manager": ["/barn", "/barn/team", "/barn/billing", "/barn/checklists", "/barn/clients", "/barn/feed", "/barn/places", "/barn/tack", "/barn/waivers", "/barn-announcements", "/insurance", "/waiver"],
  "today-reminders": ["/today", "/calendar", "/reminders", "/needs-you", "/notifications", "/goals"],
  "results-standings": ["/results", "/standings", "/add-results", "/programs", "/person"],
  "events-entries": ["/events", "/event", "/event/live", "/event/tickets", "/e"],
  "producer-office": ["/producer", "/event-auctions", "/pos", "/sponsors"],
  "riding-training": ["/ride", "/ride/plans", "/ride/progress", "/ride/safety", "/coaching", "/lesson-horses"],
  ridelog: ["/ride/log"],
  rideout: ["/ride/track", "/ride/routes"],
  "video-ai": ["/video"],
  "breeding-stallions": ["/breeding", "/stallions", "/sires", "/incentives", "/genetics"],
  "directory-services": ["/directory", "/businesses", "/services", "/jobs", "/community/jobs", "/profiles", "/p"],
  marketplace: ["/market", "/auctions", "/sales"],
  money: ["/money", "/wallet", "/money/bills", "/money/mileage", "/money/recurring", "/money/year-end"],
  learn: ["/learn", "/learn/courses", "/learn/glossary", "/learn/patterns", "/learn/quiz", "/news", "/rules"],
  academy: ["/learn/videos"],
  "racing-fan": ["/racing", "/fan"],
  posttime: ["/race-picks"],
  tools: ["/tools", "/tools/calculators", "/tools/payout", "/tools/ration", "/tools/qr", "/tools/stall-card", "/arena"],
  runclock: ["/tools/timer"],
  "travel-hauling": ["/travel", "/travel/trips", "/travel/stops", "/travel/roadside"],
  haulroute: ["/travel/haul"],
  "cattle-stock": ["/stock"],
  "invites-affiliates": ["/invite"],
  crm: ["/crm"],
  "business-studio": ["/business"],
  yallsify: ["/sites"],
  clubs: ["/groups"],
  "app-store": ["/apps", "/areas"],
  "app-shell": ["/search"],
  ranchsky: ["/weather"],
  acrebook: ["/acres"],
  hayfield: ["/hay"],
  homestead: ["/homestead"],
  barnpets: ["/pets"],
  safehaven: ["/community/rescue"],
  ranchwatch: ["/connect/cameras"],
  barnkit: ["/kit"],
  brandbook: ["/brands"],
  prodesk: ["/vet"],
  "accounts-signin": ["/account", "/account/card", "/settings", "/setup", "/members", "/u"],
  safety: ["/parent"],
  "trust-safety": ["/safety"],
  "plans-billing": ["/plans"],
  "admin-support": ["/support", "/audit"],
  "admin-studio": ["/admin"],
  ingestion: ["/admin/ingestion"],
  "knowledge-vaults": ["/knowledge"],
  "open-ag": ["/knowledge/open-ag"],
  "proactive-ai": ["/ai/proactive"],
};

const BY_LENGTH = Object.entries(SCREENS)
  .flatMap(([app, paths]) => paths.map((path) => ({ app, path })))
  .sort((a, b) => b.path.length - a.path.length);

export function appOfPath(path: string): string | null {
  return BY_LENGTH.find((s) => path === s.path || path.startsWith(`${s.path}/`))?.app ?? null;
}

export const screensOf = (app: string): readonly string[] => SCREENS[app] ?? [];
export const APP_KEYS_WITH_SCREENS: readonly string[] = Object.keys(SCREENS);
