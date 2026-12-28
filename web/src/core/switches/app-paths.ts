import type { SWITCHES } from "@core/policy/switches";

// Named here, not taken from live-flag.ts: menus in the browser use this file, and that one is server-only.
type SwitchKey = keyof typeof SWITCHES;

// Which app a page belongs to, so turning an app off in Admin closes its pages and takes it off the menus.
// The longest match wins. Sign-in, help, safety, plans, legal and Admin are not here: they can't be turned off.
const APP_PATHS: Partial<Record<SwitchKey, readonly string[]>> = {
  app_chat_ai: ["/chat", "/ai"],
  app_social_feed: ["/feed", "/groups", "/community", "/people"],
  app_messages: ["/messages"],
  app_my_horses: ["/horses", "/goals", "/lesson-horses"],
  app_horse_health: ["/care", "/health", "/vet"],
  app_uploads_documents: ["/uploads"],
  app_barn_manager: ["/barn", "/barn-announcements"],
  app_today_reminders: ["/today", "/calendar", "/reminders"],
  app_results_standings: ["/results", "/standings", "/add-results"],
  app_events_entries: ["/events", "/event"],
  app_producer_office: ["/producer", "/arena"],
  app_racing_fan: ["/fan", "/race-picks", "/racing"],
  app_riding_training: ["/ride", "/coaching"],
  app_video_ai: ["/video"],
  app_breeding_stallions: ["/breeding", "/stallions", "/sires", "/genetics"],
  app_incentives: ["/incentives", "/programs"],
  app_marketplace: ["/market", "/sales"],
  app_auctions: ["/auctions"],
  app_directory_services: ["/directory", "/businesses", "/profiles"],
  app_jobs: ["/jobs"],
  app_learn: ["/learn", "/rules"],
  app_wiki: ["/wiki", "/horse"],
  app_news: ["/news"],
  app_tools: ["/tools"],
  app_travel_hauling: ["/travel", "/weather"],
  app_money: ["/money"],
  app_yalls_cash_wallet: ["/wallet", "/pay"],
  app_cattle_stock: ["/stock"],
  app_insurance: ["/insurance"],
  app_invites_affiliates: ["/invite"],
  app_search: ["/search"],
  app_app_store: ["/apps"],
  app_meet: ["/meet"],
};

const BY_LENGTH = Object.entries(APP_PATHS)
  .flatMap(([app, paths]) => (paths ?? []).map((path) => ({ app, path })))
  .sort((a, b) => b.path.length - a.path.length);

/** The app switch a page obeys, or null when no switch closes it. */
export function appOfPath(path: string): string | null {
  const clean = path.split(/[?#]/)[0] ?? path;
  return BY_LENGTH.find((x) => clean === x.path || clean.startsWith(`${x.path}/`))?.app ?? null;
}

/** Is this page's app turned off for the person looking? */
export function pathIsOff(path: string, off: readonly string[]): boolean {
  if (off.length === 0) return false;
  const app = appOfPath(path);
  return app !== null && off.includes(app);
}
