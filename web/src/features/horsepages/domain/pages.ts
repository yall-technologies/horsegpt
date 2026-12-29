// A page as the HorsePages screen shows it: where it opens, its short address, and who sees it.
export type MyPage = { kind: "page" | "horse"; id: string; name: string; sort_of: string; place: string | null; seen_by: string; slug: string | null; address: string | null; old: string[]; fixed: boolean };
export type FoundPage = { kind: "page" | "horse"; id: string; name: string; sort_of: string; place: string | null; ref: string; thing: string | null; claimed: boolean };

const SORT: Record<string, string> = { farm: "Farm", business: "Business", rider: "Rider", trainer: "Trainer", event: "Event", producer: "Producer", organization: "Organization", horse: "Horse" };
export const sortText = (sort: string): string => SORT[sort] ?? "Page";
const SEEN: Record<string, string> = { public: "Everyone", members: "Members", team: "Your team", owner: "Only you" };
export const seenText = (by: string): string => SEEN[by] ?? "Members";

const SHORT = { page: "/p/", horse: "/h/" } as const;
/** The page itself. A horse here is one a member added, so its number starts with a-. */
export const homeOf = (kind: "page" | "horse", ref: string): string => (kind === "page" ? `/profiles/${ref}` : `/horses/a-${ref}`);
export const homeOfMine = (p: MyPage): string => homeOf(p.kind, p.kind === "page" ? p.slug ?? "" : p.id);
/** The address to hand out: the short one when there is one, or the page's own. */
export const shareOf = (p: MyPage): string => (p.address ? SHORT[p.kind] + p.address : homeOfMine(p));
export const shortStart = (p: Pick<MyPage, "kind">): string => SHORT[p.kind];

/** Said under Share, for a page and not a post. */
export const SHARE_NOTE = "Only the link is shared. People see the page if they're on HorseGPT and it's shared with them.";

const WORDS: Record<string, string> = {
  HG_SIGN_IN: "Sign in first.",
  HG_NOT_YOURS: "Only the person who runs this page can change its address.",
  HG_BAD_ADDRESS: "Use 3 to 60 letters and numbers. A few words, like admin and help, are kept back.",
  HG_ADDRESS_WORDS: "That address has a word that isn't allowed, or sounds like HorseGPT staff. Try another one.",
  HG_ADDRESS_TAKEN: "Somebody already has that address. Try another one.",
  HG_ADDRESS_LIMIT: "You've picked a lot of addresses today. Try again tomorrow.",
  HG_ADDRESS_FULL: "This page holds as many addresses as it can. Pick one it had before.",
};
export const addressProblem = (message: string | undefined): string =>
  WORDS[/HG_[A-Z_]+/.exec(message ?? "")?.[0] ?? ""] ?? "That didn't save. Check your signal and try again.";
