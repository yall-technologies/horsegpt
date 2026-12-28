export type CameFrom = "link" | "search" | "social" | "code";
export const CAME_FROM: { code: CameFrom; name: string }[] = [
  { code: "link", name: "A link or typed in" },
  { code: "code", name: "Scanned a code" },
  { code: "search", name: "A search site" },
  { code: "social", name: "Social sites" },
];
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave)\./;
const SOCIAL = /(^|\.)(facebook|instagram|tiktok|youtube|pinterest|reddit|linkedin|twitter)\.|(^|\.)(t\.co|x\.com)$/;
const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|monitor|curl|wget|python/i;

const hostOf = (address: string | null): string => (address && URL.canParse(address) ? new URL(address).hostname : "");

/** How somebody got here: what the address says, or else which kind of site sent them. */
export function cameFrom(asked: string | undefined, referer: string | null): CameFrom {
  const said = CAME_FROM.find((c) => c.code === asked)?.code;
  if (said) return said;
  const host = hostOf(referer);
  if (SEARCH.test(host)) return "search";
  return SOCIAL.test(host) ? "social" : "link";
}
/** A program reading pages, not a person. */
export const isBot = (agent: string | null): boolean => !agent || BOTS.test(agent);
