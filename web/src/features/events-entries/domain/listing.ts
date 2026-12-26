// Turns one listing from an outside source into an event. Words are kept as the source wrote them; nothing is guessed.
export type Listing = {
  ref: string; name: string; kind: string | null; start_date: string; end_date: string | null; venue: string | null; address: string | null; city: string | null; state: string | null;
  producer: string | null; source_url: string | null; details: unknown;
};
export type EventRow = {
  ref: string; name: string; kind: string; starts_on: string; ends_on: string | null; venue: string | null; address: string | null; city: string | null; state: string | null; url: string | null;
  producer: string | null; enter_how: string | null; contact: string | null; disciplines: string[]; added_money_cents: number; facts: [string, string][]; cancelled: boolean;
};
const CLASSES = "Class, entry fee, added money";
const ADDED = 2, LABEL_MAX = 60, FACT_MAX = 2000, HOW_MAX = 300, CENTS = 100;
const SPORTS: [RegExp, string][] = [[/breakaway/i, "Breakaway roping"], [/team roping/i, "Team roping"], [/goat/i, "Goat tying"], [/tie.?down/i, "Tie-down roping"]];

export function readFacts(details: unknown): [string, string][] {
  if (!Array.isArray(details)) return [];
  return details.flatMap((d): [string, string][] => {
    if (!Array.isArray(d) || typeof d[0] !== "string" || typeof d[1] !== "string" || !d[0].trim() || !d[1].trim()) return [];
    return [[d[0].trim().slice(0, LABEL_MAX), d[1].trim().slice(0, FACT_MAX)]];
  });
}
/** Added money is the third part of each class line: "Open 5D / $85.00 / $4,000.00". */
export function addedCents(classes: string | undefined): number {
  return (classes ?? "").split("\n").reduce((sum, line) => {
    const n = Number((line.split(" / ")[ADDED] ?? "").replace(/[$,\s]/g, ""));
    return sum + (Number.isFinite(n) && n > 0 ? Math.round(n * CENTS) : 0);
  }, 0);
}
/** The women's pro rodeo list: every one of its events has barrels; other sports only when a class line names them. */
export function fromWpra(l: Listing): EventRow {
  const facts = readFacts(l.details);
  const fact = (k: string) => facts.find(([label]) => label === k)?.[1];
  const phone = fact("Producer Phone");
  return {
    ref: l.ref, name: l.name, kind: /jackpot/i.test(l.kind ?? "") ? "jackpot" : "rodeo", starts_on: l.start_date, ends_on: l.end_date, venue: l.venue, address: l.address, city: l.city, state: l.state,
    url: l.source_url, producer: l.producer, enter_how: fact("Entries open")?.slice(0, HOW_MAX) ?? null, contact: phone ?? null,
    disciplines: ["Barrel racing", ...SPORTS.filter(([re]) => re.test(fact(CLASSES) ?? "")).map(([, s]) => s)], added_money_cents: addedCents(fact(CLASSES)), facts, cancelled: /cancel/i.test(fact("Status") ?? ""),
  };
}
export const READERS: Readonly<Record<string, (l: Listing) => EventRow>> = { wpra: fromWpra };
