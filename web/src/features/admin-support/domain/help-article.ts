// Help article groups, and what staff may save.
export const HELP_GROUPS = [
  ["getting_started", "Getting started"], ["horses", "Horses and records"], ["plans", "Plans and your data"],
  ["safety", "Safety"], ["phone", "On your phone"],
] as const;
const OTHER_GROUP = "More help";
export const groupName = (area: string) => HELP_GROUPS.find(([k]) => k === area)?.[1] ?? OTHER_GROUP;
/** Every group name in page order. */
export const HELP_GROUP_NAMES: string[] = [...HELP_GROUPS.map(([, name]) => name), OTHER_GROUP];

export const TITLE_MIN = 2;
export const TITLE_MAX = 160;
export const BODY_MAX = 20000;
export const FIND_MAX = 300;
export const PATH_MAX = 200;
export const SORT_MAX = 9999;
export const SORT_START = 100;
const SLUG_MAX = 80;

/** The short address of a new article, made from its title. */
export const slugFrom = (title: string) =>
  title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, SLUG_MAX).replace(/^-+|-+$/g, "");

export type ArticleInput = { slug: string; title: string; body: string; area: string; screen_path: string; sort: string; published: boolean; search_words: string };

export function checkArticle(a: ArticleInput): string | null {
  const title = a.title.trim();
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) return `Write a title of ${TITLE_MIN} to ${TITLE_MAX} letters.`;
  if (a.slug.length < TITLE_MIN) return "Put at least two letters or numbers in the title.";
  if (!a.body.trim() || a.body.length > BODY_MAX) return "Write the words of the article.";
  if (a.search_words.length > FIND_MAX) return `Keep the words people search for to ${FIND_MAX} letters.`;
  if (!HELP_GROUPS.some(([k]) => k === a.area)) return "Pick a group.";
  if (a.screen_path && (!/^\/(?!\/)[^ ]*$/.test(a.screen_path) || a.screen_path.length > PATH_MAX)) return "The screen address starts with / and has no spaces.";
  if (!/^\d+$/.test(a.sort) || Number(a.sort) > SORT_MAX) return `Order is a whole number from 0 to ${SORT_MAX}.`;
  return null;
}
