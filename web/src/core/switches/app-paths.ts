import type { SWITCHES } from "@core/policy/switches";

// Named here, not taken from live-flag.ts: menus in the browser use this file, and that one is server-only.
type SwitchKey = keyof typeof SWITCHES;

// Which app each page belongs to, so turning an app off in Admin closes its pages and takes it off the menus. The one list of this:
// the App Store reads it too, for the screens on an app's page and for counting opens.
// A page may sit in two apps (a big app and a smaller one inside it). It is closed when either is off, so turning off
// Riding also closes the ride log. Sign-in, help, safety, plans, legal and Admin are not here: they can't be turned off.
const APP_PATHS: Partial<Record<SwitchKey, readonly string[]>> = {
  app_chat_ai: ["/chat", "/ai"],
  app_social_feed: ["/feed", "/groups", "/community", "/people", "/posts"],
  app_messages: ["/messages"],
  app_my_horses: ["/horses", "/goals", "/lesson-horses", "/records"],
  app_horse_health: ["/care", "/health", "/vet", "/log"],
  app_uploads_documents: ["/uploads"],
  app_barn_manager: ["/barn", "/barn-announcements"],
  app_today_reminders: ["/today", "/calendar", "/reminders"],
  app_results_standings: ["/results", "/standings", "/add-results"],
  app_events_entries: ["/events", "/event"],
  app_producer_office: ["/producer", "/arena", "/event-auctions", "/sponsors"],
  app_racing_fan: ["/fan", "/race-picks", "/racing"],
  app_riding_training: ["/ride", "/coaching"],
  app_video_ai: ["/video"],
  app_breeding_stallions: ["/breeding", "/stallions", "/sires", "/genetics"],
  app_incentives: ["/incentives", "/programs"],
  app_marketplace: ["/market", "/sales", "/pos", "/deal-papers", "/crew"],
  app_auctions: ["/auctions"],
  app_directory_services: ["/directory", "/businesses", "/profiles", "/services"],
  app_jobs: ["/jobs", "/community/jobs"],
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
  app_meet: ["/meet", "/community/meet"],
  // Smaller apps: their own page, or one inside a bigger app.
  app_vetvault: ["/care"],
  app_ridelog: ["/ride/log"],
  app_rideout: ["/ride/track", "/ride/routes"],
  app_academy: ["/learn/videos"],
  app_posttime: ["/race-picks"],
  app_runclock: ["/tools/timer"],
  app_haulroute: ["/travel/haul"],
  app_ranchsky: ["/weather"],
  app_clubs: ["/groups"],
  app_horsepages: ["/pages"],
  app_safehaven: ["/community/rescue"],
  app_ranchwatch: ["/connect/cameras"],
  app_prodesk: ["/vet"],
  app_crm: ["/crm"],
  app_business_studio: ["/business/studio"],
  app_yallsify: ["/sites"],
  app_acrebook: ["/acres"],
  app_hayfield: ["/hay"],
  app_homestead: ["/homestead"],
  app_barnpets: ["/pets"],
  app_barnkit: ["/kit"],
  app_brandbook: ["/brands"],
  app_knowledge_vaults: ["/knowledge"],
  app_open_ag: ["/knowledge/open-ag"],
  app_proactive_ai: ["/ai/proactive"],
};

const BY_LENGTH = Object.entries(APP_PATHS)
  .flatMap(([app, paths]) => (paths ?? []).map((path) => ({ app, path })))
  .sort((a, b) => b.path.length - a.path.length);

/** Every app switch a page obeys, the closest one first. Empty when no switch closes it. */
export function appsOfPath(path: string): string[] {
  const clean = path.split(/[?#]/)[0] ?? path;
  return [...new Set(BY_LENGTH.filter((x) => clean === x.path || clean.startsWith(`${x.path}/`)).map((x) => x.app))];
}

/** Is this page's app turned off for the person looking? */
export const pathIsOff = (path: string, off: readonly string[]): boolean => off.length > 0 && appsOfPath(path).some((app) => off.includes(app));

/** The pages one app switch closes. */
export const pathsOfApp = (key: string): readonly string[] => APP_PATHS[key as SwitchKey] ?? [];
