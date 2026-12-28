/** What one website holds, and the longest each box may be (the database holds the same limits). */
export type Block = { title: string; body: string };
export type Site = {
  id: string; page_id: string; slug: string; title: string; tagline: string | null; look: string; blocks: Block[];
  phone: string | null; email: string | null; address: string | null; hours: string | null;
  shows: string[]; contact_form: boolean; published: boolean; hidden_at: string | null;
  domain: string | null; domain_key: string | null; domain_ok_at: string | null;
};
export const MAX = { slug: 40, title: 80, tagline: 160, phone: 30, email: 200, address: 200, hours: 300, blockTitle: 120, blockBody: 4000, newsTitle: 120, newsBody: 8000, name: 120, message: 2000, about: 160, question: 2000 } as const;
export const MIN = { newsTitle: 3, name: 2, message: 2 } as const;
export const SLUG = /^[a-z0-9-]{3,40}$/;
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const SLUG_RULE = "3 to 40 small letters, numbers or dashes. No spaces.";

export const PARTS = [
  { code: "horses", name: "Horses", words: "Horses on your page that everybody may see." },
  { code: "sales", name: "For sale", words: "Your listings that are up for sale right now." },
  { code: "offers", name: "Offers", words: "Running offers that are open to anybody." },
  { code: "events", name: "Shows and events", words: "Your coming shows that are published." },
  { code: "news", name: "News", words: "Posts you write under News." },
  { code: "answers", name: "Questions and answers", words: "Answers you chose to show on your page." },
] as const;

export const LOOKS = [
  { code: "barn", name: "Barn", words: "Deep green top" },
  { code: "hay", name: "Hay", words: "Warm straw top" },
  { code: "sky", name: "Sky", words: "Pale blue top" },
  { code: "ink", name: "Ink", words: "Dark top, plain and bold" },
] as const;

/** Where the public website lives. */
export const sitePath = (slug: string): string => `/sites/${slug}`;
/** A box typed on any computer, with one kind of line break. */
export const oneBreak = (v: string): string => v.replace(/\r\n?/g, "\n").trim();
