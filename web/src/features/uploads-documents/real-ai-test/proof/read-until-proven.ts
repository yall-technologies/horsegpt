import "server-only";
import { createHash } from "node:crypto";
import { readStructured } from "@core/ai";
import { cogginsExpiry } from "../../../../../lib/vaccines";
import { cleanResult, gateCoggins } from "../../domain/coggins-scan";
import { dateOf, labelKind, proves, printedDates, type Line, type Printed, type Proven } from "./check";
import { againTask, formFor, FullForm, fullTask, type Field, type Seen } from "./instructions";
import { PickForm, pickedRight, pickTask, questionsFor } from "./pick";
import { cutOut, pdfPasses, photoPasses, pictures } from "./printed-text";

// Test copy only, never merged. Reads one paper again and again, by itself, until every field is proven or the looks run out.
// Nobody is asked to type. A paper that isn't proven never counts as good.
const MOST_LOOKS = 5;
type Content = Parameters<typeof readStructured>[0]["messages"][number]["content"];
type Look = { how: string; asked: Field[]; ms: number; error: string | null; seen: Seen | null; picks?: string[] };

const where = (missing: Field[], pass: Printed): Line[] => pass.filter((l) => (missing.includes("dates") && (printedDates([l]).length || labelKind(l.text) === "test")) || (missing.includes("result") && /result|interpret|finding/i.test(l.text)));

/** The plain text reader's part, the same every time, so a paper that is read in three runs is prepared once. */
const ready = new Map<string, ReturnType<typeof prepare>>();
async function prepare(bytes: Uint8Array, isPdf: boolean) {
  const t0 = Date.now(), pics = isPdf ? null : await pictures(bytes), pdf = isPdf ? await pdfPasses(bytes) : null;
  return { pics, pdf, passes: pics ? await photoPasses(pics) : pdf?.passes ?? [], textMs: Date.now() - t0 };
}
function plainText(bytes: Uint8Array, isPdf: boolean) {
  const id = createHash("sha256").update(bytes).digest("hex"), had = ready.get(id) ?? prepare(bytes, isPdf);
  ready.set(id, had);
  return had;
}

export async function readUntilProven(bytes: Uint8Array, isPdf: boolean, onDay: string) {
  const { pics, pdf, passes, textMs } = await plainText(bytes, isPdf);
  const proven: Proven = {}, looks: Look[] = [];
  let blanks = 0, noes = 0;
  const missing = (): Field[] => proven.kind === false ? [] : [...(proven.kind === undefined ? ["kind" as const] : []), ...(proven.testDate === undefined ? ["dates" as const] : []), ...(proven.result === undefined ? ["result" as const] : [])];
  const photo = (data: Buffer): Content => [{ type: "text", text: "This is the paper." }, { type: "file", data, mediaType: "image/jpeg" }] as Content;
  while (missing().length && looks.length < MOST_LOOKS) {
    const at = looks.length, asked = missing(), whole = at === 0;
    let how = "whole paper", content: Content;
    if (pdf) content = [{ type: "text", text: `Copy from this paper. This is the printed text of the PDF:\n\n${pdf.text}` }] as Content;
    else {
      const cut = at === 2 || at === 4 ? await cutOut(pics!.big, where(asked, passes[2] ?? [])) : null;
      how = cut ? "that part, larger" : at % 2 ? "whole paper, larger" : "whole paper";
      content = photo(cut ?? (at % 2 ? pics!.big : pics!.plain));
    }
    const t = Date.now();
    try {
      const { output } = await readStructured({ system: whole ? fullTask() : againTask(asked), schema: whole ? FullForm : formFor(asked), messages: [{ role: "user", content } as Parameters<typeof readStructured>[0]["messages"][number]] });
      const seen = output as Seen;
      if (seen.result_words === "") blanks++;
      if (seen.is_coggins === false) noes++;
      Object.assign(proven, proves(seen, passes, asked, blanks, noes));
      looks.push({ how, asked, ms: Date.now() - t, error: null, seen });
    } catch (e) { looks.push({ how, asked, ms: Date.now() - t, error: (e as Error).message, seen: null }); }
  }
  // Still not proven by copying: the AI picks the text reader's words out of a list, twice, or it stays unproven.
  const left = missing(), qs = left.length ? questionsFor(left, passes, looks.map((l) => l.seen)) : null;
  let byPick = false;
  if (qs) {
    let right = 0;
    for (let turn = 0; turn < 2 && right === turn; turn++) {
      const t = Date.now(), cut = pics ? await cutOut(pics.big, where(left, passes[2] ?? [])) : null, how = `pick from a list, ${turn + 1}`;
      const content = pdf ? [{ type: "text", text: `This is the printed text of the PDF:\n\n${pdf.text}` }] as Content : photo(turn ? pics!.big : cut ?? pics!.big);
      try {
        const { output } = await readStructured({ system: pickTask(qs, turn), schema: PickForm(qs.length), messages: [{ role: "user", content } as Parameters<typeof readStructured>[0]["messages"][number]] });
        if (pickedRight(qs, turn, (output as { picks: string[] }).picks)) right++;
        looks.push({ how, asked: left, ms: Date.now() - t, error: null, seen: null, picks: (output as { picks: string[] }).picks });
      } catch (e) { looks.push({ how, asked: left, ms: Date.now() - t, error: (e as Error).message, seen: null }); }
    }
    if (right === 2) {
      byPick = true;
      const [date, end] = [qs.find((q) => q.about.includes("drawn")), qs.find((q) => q.about.includes("expires"))], res = qs.find((q) => q.field === "result");
      if (date) { proven.testDate = dateOf(date.words)!; proven.end = end ? dateOf(end.words) : null; }
      if (res) proven.result = { words: res.words, means: cleanResult(res.words) };
    }
  }
  const done = missing().length === 0, end = proven.end ?? (proven.testDate ? cogginsExpiry(proven.testDate) : null);
  const good = done && proven.kind === true && gateCoggins({ testedOn: proven.testDate ?? null, expiresOn: end, result: proven.result?.means || null }, onDay).good;
  return { done, missing: missing(), proven: { ...proven, end }, good, byPick, looks, textMs, printed: passes.map((p) => p.map((l) => l.text)) };
}

/** The first look taken at its word, without any check: shows what the instructions gain by themselves. */
export function atItsWord(seen: Seen | null) {
  const day = (k: "test" | "end") => { const d = (seen?.dates ?? []).filter((x) => labelKind(x.label) === k).map((x) => dateOf(x.words)); return d[0] ?? null; };
  return { isCoggins: seen?.is_coggins ?? null, testDate: day("test"), end: day("end"), words: seen?.result_words ?? null };
}
