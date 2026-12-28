import { z } from "zod";

// Test copy only, never merged. The new instructions: copy, prove, look again. Written before the new papers (14 and up) were made.
// The examples use a made-up receipt-book date that is on none of the papers.

// The reply is tidied before it is checked, never after: a transform can't be written into the form the AI is shown.
const words = z.preprocess((v) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, 200) : ""), z.string());
/** A weak AI may write "true" or "yes" in quotes. Anything else counts as not answered, never as a no. */
const yesNo = z.preprocess((v) => (typeof v === "boolean" ? v : /^(true|yes)$/i.test(String(v)) ? true : /^(false|no)$/i.test(String(v)) ? false : undefined), z.boolean().optional());
export const DateSeen = z.object({
  label: words.describe("the words printed next to or above this date"),
  words: words.describe("the date, copied letter for letter"),
});
const parts = {
  title_words: words.describe("the biggest title on the paper, copied"),
  is_coggins: yesNo,
  dates: z.preprocess((v) => (Array.isArray(v) ? v.filter((d) => d && typeof d === "object").slice(0, 20) : []), z.array(DateSeen)),
  result_label: words.describe("the words printed next to the test result, for example the name of that box"),
  result_words: z.preprocess((v) => (v === undefined ? undefined : typeof v === "string" ? v.trim().slice(0, 200) : ""), z.string().optional()).describe("everything printed in the result box, copied; \"\" when the box is empty"),
  horse_name: words, lab: words, lab_number: words, vet_name: words,
};
export const FullForm = z.object(parts);
export type Seen = Partial<z.infer<typeof FullForm>>;
export type Field = "kind" | "dates" | "result";
const FOR: Record<Field, (keyof typeof parts)[]> = { kind: ["title_words", "is_coggins"], dates: ["dates"], result: ["result_label", "result_words"] };
/** The form for a second look: only the fields that aren't proven yet. */
export const formFor = (missing: Field[]) => z.object(Object.fromEntries(missing.flatMap((m) => FOR[m]).map((k) => [k, parts[k]])));

const COPY = `You copy words off one horse paper. You are a copier, not a judge: never work anything out, never guess, never fill in what is usual.
How to copy:
- Copy each letter and number exactly as printed, in the same order.
- Dates stay as printed. If the paper shows "Paid on 04/17/2031", write {"label": "Paid on", "words": "04/17/2031"}. Writing "2031-04-17" or "17/04/2031" is wrong.
- The label is the words printed beside or above the value. It proves you looked at the right place.
- If you can't read a letter or number, write ? in its place. If nothing is printed there, write "".`;

const ABOUT: Record<Field, string> = {
  kind: `Is it a Coggins? is_coggins is true only when this paper is itself the lab report of a Coggins test, also called Equine Infectious Anemia or EIA, in any language. It is false for anything else, also for a paper that only mentions such a test. Copy the title too.`,
  dates: `Dates: go down the paper from top to bottom and list EVERY date you see, each with its own label. Don't pick one and don't leave any out.`,
  result: `Result: find the box or line for the test result. Copy its label, then copy every word in it, not just the first one. An empty box is "". Never write a result that isn't printed there.`,
};
const AGAIN = `Before you answer, look at the paper once more and compare every number and word you wrote with what is printed, one letter at a time. Check the year and the order of day and month twice. Fix what differs.`;

export const fullTask = () => [COPY, "Do these in order:", `1. ${ABOUT.kind}`, `2. ${ABOUT.dates}`, `3. ${ABOUT.result}`, "4. Copy the horse's name, the laboratory, the laboratory's number for this test and the vet, if printed.", AGAIN].join("\n");
export const againTask = (missing: Field[]) => [COPY, "This is a second, closer look at one paper, or at a part of it. Only this is needed:", ...missing.map((m, i) => `${i + 1}. ${ABOUT[m]}`), AGAIN].join("\n");
