// The lines a flyer has to carry, and the facts still missing before it can be printed.
const WHOLE = 100;

export type FlyerClass = { name: string; entryFeeCents: number; officeFeeCents: number; rule: { name: string; flyerOfficePct: number | null } | null };

/** The office charge line for each class group that goes over its payout rule, and the rules in use. */
export function requiredLines(classes: FlyerClass[], officeLine: string): { office: string[]; rules: string[]; officeLineBlank: boolean } {
  const over = new Map<number, string[]>();
  const rules = new Map<string, string[]>();
  for (const c of classes) {
    if (!c.rule) continue;
    rules.set(c.rule.name, [...(rules.get(c.rule.name) ?? []), c.name]);
    const limit = c.rule.flyerOfficePct;
    if (limit === null || c.entryFeeCents <= 0) continue;
    if ((c.officeFeeCents * WHOLE) / c.entryFeeCents > limit) over.set(limit, [...(over.get(limit) ?? []), c.name]);
  }
  const blank = !officeLine.trim();
  return {
    office: blank ? [] : [...over].map(([n, names]) => `${officeLine.replace("{n}", String(n))} (${names.join(", ")})`),
    rules: [...rules].map(([rule, names]) => `${rule}: ${names.join(", ")}`),
    officeLineBlank: blank && over.size > 0,
  };
}

export type FlyerFacts = {
  published: boolean; place: string; contact: string | null; closesAt: string | null; groundRules: string | null;
  classes: FlyerClass[]; officeLineBlank: boolean;
};

export function missingFacts(f: FlyerFacts): string[] {
  const noRule = f.classes.filter((c) => !c.rule).map((c) => c.name);
  return [
    !f.place && "Add the place.",
    !f.contact?.trim() && "Add who to call or text.",
    !f.closesAt && "Add the entry deadline.",
    !f.groundRules?.trim() && "Add the ground rules before you print.",
    !f.classes.length && "Add at least one class.",
    noRule.length > 0 && `Pick a payout rule for: ${noRule.join(", ")}.`,
    f.officeLineBlank && "The office charge line is blank. Ask the site admin to fill it in.",
    !f.published && "Publish the event so the link and code work.",
  ].filter((x): x is string => Boolean(x));
}
