import { TEXT } from "../config/limits.ts";

export type DnaTest = { id: string; test: string; lab: string | null; sent_on: string | null; back_on: string | null; result: string | null; is_shown: boolean };
type Values = Omit<DnaTest, "id">;
export type ReadTest = { ok: true; values: Values } | { ok: false; message: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function readTest(form: FormData, today: string): ReadTest {
  const text = (key: string, max: number) => String(form.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max) || null;
  const day = (key: string) => { const d = String(form.get(key) ?? ""); return DAY.test(d) ? d : null; };
  const test = text("test", TEXT.dna);
  const [sent_on, back_on] = [day("sent"), day("back")];
  if (!test) return { ok: false, message: "Type which test it is." };
  if ((sent_on ?? "") > today || (back_on ?? "") > today) return { ok: false, message: "Pick days that aren't in the future." };
  if (sent_on && back_on && back_on < sent_on) return { ok: false, message: "The result can't come back before the sample was sent." };
  return { ok: true, values: { test, lab: text("lab", TEXT.dna), sent_on, back_on, result: text("result", TEXT.dnaResult), is_shown: form.get("shown") === "on" } };
}

/** Where a test stands, in plain words. */
export const dnaState = (t: Pick<DnaTest, "sent_on" | "back_on" | "result">): string => (t.result ? "Result in" : t.back_on ? "Back, no result typed yet" : t.sent_on ? "Waiting on the lab" : "Not sent yet");
