// Checks what the model says it read off a policy page. Every value is checked on its own: one that doesn't fit is
// dropped, never guessed. Words on the page are only ever words in a box, so text giving orders does nothing.
import { z } from "zod";

const text = z.string().nullable().catch(null), num = z.number().nullable().catch(null);
/** The shape the model is asked for. */
export const PaperAnswer = z.object({
  company: text, number: text, agent: text, phone: text, starts: text, ends: text, covers: num, deductible: num, premium: num, kind: text,
  unsure: z.array(z.string()).nullable().catch(null),
});
const BOX = { company: "company", number: "number", agent: "agent", phone: "claim_phone", starts: "starts", ends: "ends", covers: "covers", deductible: "deductible", premium: "premium", kind: "kind" } as const;
const LABEL = { company: "Insurance company", number: "Policy number", agent: "Agent", phone: "Claim phone", starts: "Starts", ends: "Ends", covers: "Covers up to ($)", deductible: "Deductible ($)", premium: "Premium ($)", kind: "Kind" } as const;
type Field = keyof typeof BOX;
const LONGEST = { company: 120, number: 60, agent: 160, phone: 40 } as const;
const MOST_DOLLARS = 1_000_000_000;
const Words = z.string().transform((s) => s.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim()).pipe(z.string().min(1));
const Day = z.iso.date(), Dollars = z.number().min(0).max(MOST_DOLLARS);

/** The boxes to fill, and the labels the member should look at: left empty, or read but not sure. */
export function checkPaper(raw: unknown, kinds: readonly string[]): { boxes: Record<string, string>; check: string[] } {
  const a = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const boxes: Record<string, string> = {};
  for (const k of ["company", "number", "agent", "phone"] as const) { const v = Words.safeParse(a[k]); if (v.success) boxes[BOX[k]] = v.data.slice(0, LONGEST[k]); }
  for (const k of ["starts", "ends"] as const) { const v = Day.safeParse(a[k]); if (v.success) boxes[BOX[k]] = v.data; }
  if (boxes.starts && boxes.ends && boxes.ends < boxes.starts) { delete boxes.starts; delete boxes.ends; }
  for (const k of ["covers", "deductible", "premium"] as const) { const v = Dollars.safeParse(a[k]); if (v.success) boxes[BOX[k]] = v.data.toFixed(2); }
  if (typeof a.kind === "string" && kinds.includes(a.kind)) boxes.kind = a.kind;
  const unsure = Array.isArray(a.unsure) ? a.unsure : [];
  return { boxes, check: (Object.keys(BOX) as Field[]).filter((k) => !(BOX[k] in boxes) || unsure.includes(k)).map((k) => LABEL[k]) };
}
