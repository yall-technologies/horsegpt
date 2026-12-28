import type { Block } from "./site";

export type PublicHorse = { name: string; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; sire: string | null; dam: string | null };
export type PublicSale = { id: string; title: string; kind: string; price_cents: number | null; price_mode: string | null; breed: string | null; sex: string | null; foal_year: number | null; city: string | null; state: string | null; words: string | null };
export type PublicOffer = { title: string; details: string | null; kind: string; percent_off: number | null; amount_cents: number | null; ends_on: string | null };
export type PublicEvent = { name: string; slug: string; kind: string | null; starts_on: string; ends_on: string | null; venue: string | null; city: string | null; state: string | null };
export type PublicNews = { id: string; title: string; body: string; created_at: string };
export type PublicAnswer = { question: string; answer: string };
/** Everything a visitor may see. A part the owner left off is null. */
export type PublicSite = {
  id: string; slug: string; title: string; tagline: string | null; look: string; blocks: Block[]; phone: string | null; email: string | null;
  address: string | null; hours: string | null; contact_form: boolean; page_slug: string; page_name: string;
  horses: PublicHorse[] | null; sales: PublicSale[] | null; offers: PublicOffer[] | null; events: PublicEvent[] | null; news: PublicNews[] | null; answers: PublicAnswer[] | null;
};
