// Plain rules for sponsors, spots and offers. No server parts, so tests load this file as it is.

/** What a sponsor's money is for: [saved value, what the office picks, what riders read]. */
export const GIVES = [
  ["added_money", "Added money", "Gives added money"],
  ["entry_fees", "Entry fees", "Pays entry fees"],
  ["award", "An award", "Gives an award"],
  ["other", "Something else", ""],
] as const;
export const givesValue = (v: string) => GIVES.find(([k]) => k === v)?.[0] ?? null;
export const givesLine = (v: string | null) => GIVES.find(([k]) => k === v)?.[2] ?? "";

/** An Admin list typed with semicolons, as clean items. */
export const listItems = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);

export const isHttps = (v: string) => /^https:\/\/\S+$/.test(v);

/** "How many can claim it": null for no limit, "bad" when it isn't a whole number above zero. */
export function claimLimit(raw: string): number | null | "bad" {
  const t = raw.replace(/[,\s]/g, "");
  if (!t) return null;
  return /^\d+$/.test(t) && Number(t) > 0 ? Number(t) : "bad";
}

/** Ticking "add to added money" only makes sense for an added-money spot with a price and a class. */
export const canAddMoney = (s: { gives_for: string | null; class_id: string | null; price_cents: number | string }) =>
  s.gives_for === "added_money" && Boolean(s.class_id) && Number(s.price_cents) > 0;

export const SPOT_WORDS: Record<string, string> = { open: "Open", taken: "Taken", closed: "Closed" };
export const ASK_WORDS: Record<string, string> = { open: "Waiting for an answer", yes: "Yes", no: "Not this time", withdrawn: "You took it back" };
