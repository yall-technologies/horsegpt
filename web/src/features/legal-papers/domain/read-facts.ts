import type { Facts, PaperField } from "./template";

const CENTS = 100;
const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const WHOLE = /^\d{1,4}$/;
/** What was typed in the boxes of one contract, or the words to say when a box can't be read. An empty box is left out: a paper can be saved half done. */
export function readFacts(fields: readonly PaperField[], typed: (key: string) => string): { facts: Facts } | { problem: string } {
  const facts: Record<string, string> = {};
  for (const f of fields) {
    const v = typed(f.key).trim();
    if (!v) continue;
    if (f.type === "money") {
      const clean = v.replace(/[$,\s]/g, "");
      if (!MONEY.test(clean)) return { problem: `Write a dollar amount for "${f.label}", like 1,250 or 1250.50.` };
      facts[f.key] = String(Math.round(Number(clean) * CENTS));
    } else if (f.type === "number" && !WHOLE.test(v)) return { problem: `Write a whole number for "${f.label}".` };
    else if (f.type === "date" && !DAY.test(v)) return { problem: `Pick a day for "${f.label}".` };
    else facts[f.key] = v;
  }
  return { facts };
}
