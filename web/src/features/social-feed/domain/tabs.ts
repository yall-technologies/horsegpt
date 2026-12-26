// The lists on the Feed screen, in the order they show. "ranked" lists page by place, the rest by date.
export const FEED_TABS = [
  { key: "following", label: "Following" },
  { key: "foryou", label: "For you", ranked: true },
  { key: "friends", label: "Friends" },
  { key: "favorites", label: "Favorites" },
  { key: "near", label: "Near me" },
  { key: "everyone", label: "Everyone" },
] as const;
export type FeedTab = (typeof FEED_TABS)[number]["key"];
export const feedTab = (v: string | undefined): FeedTab => FEED_TABS.find((t) => t.key === v)?.key ?? "following";
export const isRanked = (tab: string): boolean => tab === "explore" || FEED_TABS.some((t) => t.key === tab && "ranked" in t);

// My own shelves (/feed/mine): what each holds and what can be done there.
export const SHELVES = [
  { key: "drafts", label: "Drafts", empty: "No drafts. Tap Save as draft on a post to finish it later." },
  { key: "scheduled", label: "Scheduled", empty: "Nothing is waiting to go up." },
  { key: "memories", label: "On this day", empty: "You didn't post on this day in past years." },
  { key: "mystories", label: "My stories", empty: "You have no story up right now." },
  { key: "archive", label: "Archive", empty: "Nothing archived. An archived post is hidden from everyone but you." },
  { key: "deleted", label: "Recently deleted", empty: "Nothing deleted lately." },
] as const;
export type Shelf = (typeof SHELVES)[number]["key"];
export const shelfOf = (v: string | undefined): Shelf => SHELVES.find((s) => s.key === v)?.key ?? "drafts";
