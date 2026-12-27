export const FACTS = { name: "Name", breed: "Breed", sex: "Sex", foal_year: "Year foaled", color: "Color" } as const;
export type FactKey = keyof typeof FACTS;
export const FACT_KEYS = Object.keys(FACTS) as FactKey[];
export const QUOTE_STATUS = { open: "Waiting", answered: "Answered", declined: "Can't quote", closed: "Closed" } as const;
export type QuoteStatus = keyof typeof QUOTE_STATUS;
export type Quote = {
  id: string; mine: boolean; agentPageId: string; kind: string; coversCents: number | null; facts: Partial<Record<FactKey, string>>; words: string | null; reach: string;
  status: QuoteStatus; answer: string | null; premiumCents: number | null; sentOn: string;
};
export type Agent = { id: string; name: string; place: string; slug: string; onHere: boolean };
