import "server-only";
import { createHash } from "node:crypto";
import type { z } from "zod";
import { readStructured } from "@core/ai";
import { isItThereTask, LETTERS, Mark, markTask, meaningTask, NONE, OTHER_DATES, Pick, pickTask, pieceTask, Side, sideTask, wholeForm, wholeTask, Words, type WholeSeen } from "./ask";
import { alsoSays, choiceWords, explained, find, heading, isLabel, labelPrinted, leftOver, markedInText, mentions, otherTitle, ownName, readable, titleOf, unexplained, type Found } from "./find";
import { cutOut, inkIn, onePassMore, pdfPasses, photoPasses, pictures, sideBySide, signsIn, withoutRules, type Grey } from "./printed-text";
import type { Box, Field, Paper, Printed } from "./shape";
import { ticked } from "./ticks";
import { ANY_DATE, compare, dateOf, flat, letters, NUMBER, settled, valueOf } from "./values";

// Test copy only, never merged. Reads any paper that is described in papers/, by itself, until every field is proven or the looks run out.
// A value counts only when two witnesses that work differently say the same: a plain text reader with no AI in it, and the AI.
// Nobody is asked to type. What isn't proven is never told as a fact.
const MOST_LOOKS = 40, MOST_MS = 6 * 60_000, COPIES = 6, PICKS = 4, SAME_OTHER = 3;
type Content = Parameters<typeof readStructured>[0]["messages"][number]["content"];
export type Look = { how: string; about: string; ms: number; error: string | null; seen: unknown; says?: string };
/** What the text reader makes of one field. `at`: the pass its place on the picture comes from. */
type Print = { state: "value" | "blank" | "ticks" | "absent" | "unsure"; words: string; value: string; need: number; found: (Found & { at: number })[]; boxes?: { value: string; box: Box }[]; at?: number };
export type Proof = { words: string; value: string; how: "copied" | "picked" | "marked" | "empty" | "not printed" };

const ready = new Map<string, ReturnType<typeof prepare>>();
async function prepare(bytes: Uint8Array, isPdf: boolean) {
  const t0 = Date.now(), pics = isPdf ? null : await pictures(bytes), pdf = isPdf ? await pdfPasses(bytes) : null;
  const passes = pics ? await photoPasses(pics) : pdf?.passes ?? [], greys: (Grey | null)[] = pics ? [...pics.greys] : [];
  return { pics, pdf, passes, greys, clean: greys.map((g) => (g ? withoutRules(g) : null)), more: 0, textMs: Date.now() - t0 };
}
type Ready = Awaited<ReturnType<typeof prepare>>;
function plainText(bytes: Uint8Array, isPdf: boolean) {
  const id = createHash("sha256").update(bytes).digest("hex"), had = ready.get(id) ?? prepare(bytes, isPdf);
  ready.set(id, had);
  return had;
}

/** The box beside a label (to the next words or the edge) and the one under it, both without a drop of ink. */
function empty(r: Ready, at: number, label: Box): boolean {
  const g = r.clean[at], page = r.passes[at];
  if (!g || !page) return false;
  const h = label.y1 - label.y0, parts = page.flatMap((l) => (l.parts ?? []).map((p) => ({ x0: p.x0, x1: p.x1, y0: l.box?.y0 ?? 0, y1: l.box?.y1 ?? 0 })));
  const right = Math.min(g.width * 0.97, ...parts.filter((p) => p.x0 > label.x1 && p.y0 < label.y1 && p.y1 > label.y0).map((p) => p.x0 - h * 0.4));
  // Words right beside the label may be its value after all, whatever they look like: that is not an empty box.
  const near = parts.some((p) => p.x0 > label.x1 && p.x0 < label.x1 + h * 5 && p.y0 < label.y1 && p.y1 > label.y0), below = parts.some((p) => p.y0 >= label.y1 && p.y0 < label.y1 + h * 1.2 && p.x0 < label.x1 && p.x1 > label.x0);
  if (near && below) return false;
  const under = Math.min(label.y1 + h * 2, ...parts.filter((p) => p.y0 >= label.y1 && p.x0 < label.x1 && p.x1 > label.x0).map((p) => p.y0 - 2));
  return inkIn(g, { x0: label.x1 + h * 0.4, x1: Math.max(label.x1 + h * 0.4 + 4, right), y0: label.y0, y1: label.y1 }) < 0.004 && inkIn(g, { x0: label.x0, x1: Math.max(label.x1, Math.min(right, label.x0 + h * 12)), y0: label.y1 + h * 0.35, y1: Math.max(label.y1 + h * 0.35 + 1, under) }) < 0.004;
}

/** Something stands beside or right under a value that this pass could not read, such as a second choice with its tick box. */
function unread(r: Ready, x: Found & { at: number }): boolean {
  const g = r.clean[x.at], page = r.passes[x.at], own = x.own;
  if (!g || !page || !own) return false;
  const h = x.letter || own.y1 - own.y0, read = page.flatMap((l) => (l.parts ?? []).flatMap((p) => (p.words ?? []).map((w) => ({ x0: w.x0 - h * 0.25, x1: w.x1 + h * 0.25, y0: w.y0 - h * 0.25, y1: w.y1 + h * 0.25 }))));
  const bare = (z: Box) => {
    const x0 = Math.max(0, Math.round(z.x0)), x1 = Math.min(g.width, Math.round(z.x1)), near = read.filter((w) => w.x1 > x0 && w.x0 < x1 && w.y1 > z.y0 && w.y0 < z.y1); let ink = 0;
    for (let y = Math.max(0, Math.round(z.y0)); y < Math.min(g.height, z.y1); y++) for (let q = x0; q < x1; q++) if ((g.data[y * g.width + q] ?? 255) < 130 && !near.some((w) => q >= w.x0 && q <= w.x1 && y >= w.y0 && y <= w.y1)) ink++;
    return ink > h * h * 0.12;
  };
  const row = page.flatMap((l) => (l.parts ?? []).filter((p) => l.box && l.box.y0 < own.y1 && l.box.y1 > own.y0 && p.x0 > own.x1 + h * 0.3).map((p) => p.x0)), right = Math.min(g.width * 0.97, own.x1 + h * 14, ...row);
  const left = x.label && x.label.x1 < own.x0 && x.label.y1 > own.y0 ? x.label.x1 : own.x0;
  return bare({ x0: own.x1, x1: right, y0: own.y0, y1: own.y1 }) || (left < own.x0 && bare({ x0: left, x1: own.x0, y0: own.y0, y1: own.y1 }));
}

/** What the passes of the text reader say together about one field. */
function printed(paper: Paper, f: Field, r: Ready): Print {
  const none = { words: "", value: "", need: 1 }, found = r.passes.flatMap((p, at) => find(paper, f, p).map((x) => ({ ...x, at }))), two = r.pdf ? 1 : 2;
  if (f.choices) {
    if (r.pdf) { const m = markedInText(f, r.passes[0]?.map((l) => l.text).join("\n") ?? ""); if (m) return { state: "value", words: f.choices.find((c) => c.value === m)!.shown, value: m, need: 1, found: [] }; if (m === "") return { ...none, state: "unsure", found }; }
    const rows = r.passes.map((p) => choiceWords(paper, f, p));
    if (rows.some((w) => w.length)) {
      // Counted on every picture that shows the boxes; one that says otherwise stops it.
      const seen = rows.flatMap((w, at) => { const g = r.greys[at], t = g && w.length ? ticked(g, w) ?? ticked(r.clean[at]!, w) : null; return t ? [{ ...t, at }] : []; }), v = seen[0];
      const shown = v && f.choices.find((c) => c.value === v.value)?.shown;
      return v && shown && seen.length >= two && seen.every((s) => s.value === v.value) ? { state: "ticks", words: shown, value: v.value, need: 1, found, boxes: v.boxes, at: v.at } : { ...none, state: "unsure", found };
    }
  }
  // One pass, one vote: a pass that finds two different values for the same thing votes for neither.
  const votes = new Map<string, number>(); let split = 0;
  for (const at of r.passes.keys()) { const v = [...new Set(found.filter((x) => x.at === at && (x.value || f.type === "choice" || f.type === "text")).map((x) => x.value))]; if (v.length === 1) votes.set(v[0]!, (votes.get(v[0]!) ?? 0) + 1); else if (v.length) split++; }
  const [top, next] = [...votes].sort((a, b) => b[1] - a[1]);
  if (top) {
    if (top[1] <= (next?.[1] ?? 0) || top[1] <= split) return { ...none, state: "unsure", found };
    if (!top[0]) return { ...none, state: next || (!r.pdf && !found.some((x) => x.label && empty(r, x.at, x.label))) ? "unsure" : "blank", found };
    const mine = found.filter((x) => x.value === top[0]), words = mine.at(-1)!.words;
    // Good news needs a page that never says the opposite, and every pass that saw the box; or three passes against one that read rubbish there.
    const doubt = f.notWhile?.value === top[0] ? found.filter((x) => x.value !== top[0]) : [];
    if (f.notWhile?.value === top[0] && ((doubt.length && (top[1] < 3 || [...votes.values()].reduce((a, b) => a + b, 0) - top[1] + split > 1 || doubt.some((x) => f.notWhile!.unsettles.test(flat(x.words))))) || r.passes.some((p) => alsoSays(f, p)) || mine.some((x) => unread(r, x)))) return { ...none, state: "unsure", found };
    return { state: "value", words, value: top[0], need: top[1] >= two ? 1 : 2, found: mine };
  }
  const enough = r.passes.filter(readable).length >= two;
  return { ...none, state: enough && !r.passes.some((p) => labelPrinted(f, p, paper)) && (f.type !== "date" || !unexplained(paper, r.passes).length) ? "absent" : "unsure", found };
}

/** Wrong choices that look like the right one, so picking it means having looked. */
function choices(f: Field | null, words: string, turn: number, said: string[]): string[] {
  const bump = (at: RegExp, by: number) => words.replace(at, (d) => String((Number(d) + by) % 10)), swap = (n: number) => { const i = Math.floor(words.length * n); return words.slice(0, i) + (words[i] === "R" || words[i] === "r" ? "N" : "R") + words.slice(i + 1); };
  const wrong = f?.choices ? f.choices.map((c) => c.shown).concat("Pending") : /\d/.test(words) ? [...said, bump(/\d(?=\D*$)/, 4), bump(/\d(?=\D)/, 3), bump(/\d(?=\D*$)/, 7)] : [...said, swap(0.4), swap(0.75), swap(0.15)];
  const real = f ? valueOf(f, words) : letters(words), other = [...new Set(wrong)].filter((w) => w && (f ? valueOf(f, w) !== real : letters(w) !== real) && letters(w).slice(0, 3) !== (f?.choices ? letters(words).slice(0, 3) : "-")).slice(0, 3), list = [words, ...other], k = (turn * 2 + words.length + 1) % list.length;
  return [...list.slice(k), ...list.slice(0, k), NONE];
}

export async function readPaper(paper: Paper, bytes: Uint8Array, isPdf: boolean) {
  const r = await plainText(bytes, isPdf), t0 = Date.now(), looks: Look[] = [], proven: Record<string, Proof> = {}, missing: string[] = [];
  let kind: boolean | undefined, noes = 0;
  const prints = () => Object.fromEntries(paper.fields.map((f) => [f.key, printed(paper, f, r)])) as Record<string, Print>;
  let print = prints();
  // Where the passes don't agree, the text reader looks up to twice more, at the photo made ready in other ways, before the AI is asked at all.
  while (r.pics && r.more < 2 && paper.fields.some((f) => print[f.key]!.state === "unsure" || print[f.key]!.need > 1)) {
    const { grey, pass } = await onePassMore(r.pics, r.more++);
    if (pass.length) { r.passes.push(pass); r.greys.push(grey); r.clean.push(withoutRules(grey)); print = prints(); }
  }
  const time = () => looks.length < MOST_LOOKS && Date.now() - t0 < MOST_MS;
  const picture = (data: Buffer): Content => [{ type: "text", text: "This is the picture." }, { type: "file", data, mediaType: "image/jpeg" }] as Content;
  const text = (t: string): Content => [{ type: "text", text: `This is the printed text:\n\n${t}` }] as Content;
  const whole = (big = false) => (r.pdf ? text(r.pdf.text) : picture(big ? r.pics!.big : r.pics!.plain));
  async function ask<T extends z.ZodType>(how: string, about: string, system: string, schema: T, content: Content): Promise<{ seen: z.infer<T>; look: Look } | null> {
    const t = Date.now(), look: Look = { how, about, ms: 0, error: null, seen: null };
    looks.push(look);
    (globalThis as { __about?: string }).__about = about; // for the pretend AI of the tests only
    try { const { output } = await readStructured({ system, schema, messages: [{ role: "user", content } as Parameters<typeof readStructured>[0]["messages"][number]] }); look.seen = output; look.ms = Date.now() - t; return { seen: output as z.infer<T>, look }; }
    catch (e) { look.error = (e as Error).message.slice(0, 300); look.ms = Date.now() - t; return null; }
  }

  // 1. One look at the whole paper. A good AI needs no more than this.
  // A pass that read next to nothing can take any big word for the title.
  const legible = r.passes.filter(readable).length ? readable : () => true;
  const titles = r.passes.flatMap((p, at) => { const l = legible(p) && titleOf(paper, p); return l ? [{ l, at }] : []; }), other = r.passes.some((p) => otherTitle(paper, p));
  const labels = paper.fields.filter((f) => !f.optional && r.passes.some((p) => labelPrinted(f, p, paper))).length, named = titles.length > 0 && !other && labels > 0;
  // "No" is never taken while the paper is titled so, or carries the same labelled boxes, or couldn't be read.
  const mayBeNo = !titles.length && r.passes.some(readable) && (other || labels + (r.passes.some((p) => mentions(paper, p)) ? 1 : 0) < 2);
  const saysTitle = (t: unknown) => typeof t === "string" && paper.title.test(flat(t)) && !paper.notPaper?.test(flat(t));
  const first = (await ask("whole paper", "everything", wholeTask(paper), wholeForm(paper), whole()))?.seen as WholeSeen | undefined;
  if (named && (first?.is_it === true || saysTitle(first?.title))) kind = true;
  if (first?.is_it === false && !saysTitle(first.title)) noes++;
  const claims: Record<string, boolean> = {};
  for (const f of paper.fields) {
    const p = print[f.key]!;
    if (f.type === "date") {
      // The AI may give the right date a vague label. The layout decides the label; a label that names something else is a no.
      const all = first?.dates ?? [], clash = (label: string) => { const t = flat(label); return Boolean(f.notLabel?.test(t)) || paper.fields.some((o) => o !== f && o.type === "date" && isLabel(o, t) && !isLabel(f, t)); };
      claims[f.key] = all.some((d) => isLabel(f, d.label) && dateOf(d.words));
      if (p.state === "value" && p.need === 1 && all.some((d) => compare(f, d.words, p.words) === "same" && !clash(d.label))) proven[f.key] = { words: p.words, value: p.value, how: "copied" };
    } else if (typeof first?.[f.key] === "string") {
      claims[f.key] = Boolean(letters(first[f.key] as string));
      if (p.state === "value" && p.need === 1 && compare(f, first[f.key] as string, p.words) === "same") proven[f.key] = { words: p.words, value: p.value, how: "copied" };
    }
  }

  /** The place on the picture, for a piece the AI can read without anything else around it. */
  const piece = async (box: Box | null, own: Box | null, at: number, letter: number, turn: number) => {
    const g = r.greys[at], b = turn % 3 === 1 ? own : box;
    return g && b ? cutOut(g, b, { room: turn % 3 === 2 ? 1.2 : 0.7, letter, size: [70, 96, 48][turn % 3]! }) : null;
  };
  /** Copying a small piece first; then picking it from a list, right twice running, in another order each time. */
  async function witness(about: string, f: Field | null, words: string, need: number, places: { box: Box | null; own: Box | null; at: number; letter: number }[], same: (copied: string) => string): Promise<"copied" | "picked" | { words: string } | null> {
    const spots = [...places].filter((p) => r.greys[p.at] && p.box).reverse(), tally: Record<string, number> = {}, said: string[] = [];
    let yes = 0;
    const show = async (turn: number) => { const s = spots[turn % Math.max(1, spots.length)], cut = s ? await piece(s.box, s.own ?? s.box, s.at, s.letter, turn) : null; return cut ? picture(cut) : whole(turn % 2 === 0); };
    if (spots.length || r.pdf) for (let turn = 0; turn < COPIES && time(); turn++) {
      const got = await ask(`a small piece, ${turn + 1}`, about, pieceTask(), Words, r.pdf ? text(r.passes[0]?.find((l) => l.text.includes(words))?.text ?? r.pdf.text) : await show(turn));
      if (!got) continue;
      const is = same(got.seen.words); got.look.says = is;
      if (is === "same") yes++; else if (is.startsWith("other")) { tally[is] = (tally[is] ?? 0) + 1; said.push(is.slice(6)); }
      else if (is.startsWith("part")) said.push(is.slice(5));
      if (yes >= need && yes > Math.max(0, ...Object.values(tally))) return "copied";
    }
    // The AI keeps reading one and the same other value there: then the two witnesses disagree, and picking may not settle it.
    // Then the text reader looks again, at the small pieces only. When it now reads what the AI kept reading, twice, that is what is printed.
    const often = Object.entries(tally).find(([, n]) => n >= SAME_OTHER)?.[0].slice(6);
    if (often && f && f.type !== "choice" && spots.length) {
      const cuts = await Promise.all([0, 3, 4, 5].map((turn) => { const s = spots[turn % spots.length]!; return piece(s.box, s.own ?? s.box, s.at, s.letter, turn); }));
      const again = (await photoPasses({ forReader: cuts.filter((c): c is Buffer => !!c) })).map((p) => p.map((l) => l.text).join(" "));
      // One reader sees a sign more than the other: the signs themselves are counted, on every picture of the place.
      const long = (v: string) => v.replace(/\s/g, "").length, own = spots.filter((s) => s.own), counts = own.map((s) => signsIn(r.greys[s.at]!, s.own!)), yes = again.some((t) => compare(f, t, often) === "same");
      if (f.type !== "text" && yes && /^[\d/.-]+$/.test(often) && valueOf(f, often) && counts.length >= 2) {
        // "02/04" and "2/4" are the same day, so the count is held against the date written the short way the paper's own reader saw it.
        const short = /(^|\/)0/.test(words) ? often : often.replace(/(^|[/.-])0(?=\d[/.-])/g, "$1");
        if (long(short) !== long(words) && counts.every((n) => n === long(short))) return { words: short };
      }
      if (again.filter((t) => compare(f, t, often) === "same").length >= 2 && !again.some((t) => compare(f, t, words) === "same")) return { words: often };
    }
    // A third way of looking: the signs are counted on every picture. When the number of signs fits what the text reader saw and not what the AI keeps seeing
    // (H146648 against H1466648), the AI is the one adding signs, and it may still pick from a list.
    const tight = (v: string) => letters(v).length, bareOften = often && f ? letters(flat(often).replace(f.label, "")) : "", signs = spots.filter((s) => s.own).map((s) => signsIn(r.greys[s.at]!, s.own!));
    const added = Boolean(f?.type === "text" && /\d/.test(words) && often && signs.length >= 2 && signs.every((n) => n === tight(words)) && bareOften.replace(/[^a-z0-9]/g, "").length !== tight(words));
    if (need > 1 || (often && !added)) return null;
    for (let turn = 0, right = 0; turn < PICKS && time(); turn++) {
      const options = choices(f, words, turn, said.filter((s) => s.length < 60).slice(-1)), got = await ask(`pick from a list, ${turn + 1}`, about, pickTask(options), Pick, await show(turn + 1));
      const ok = got && options[LETTERS.indexOf(got.seen.letter || "?")] === words;
      if (got) got.look.says = ok ? "same" : "other";
      right = ok ? right + 1 : 0;
      if (right === 2) return "picked";
    }
    return null;
  }

  // 2. What kind of paper: the AI copies the title from a small piece. It isn't asked to judge.
  const titleWords = titles.at(-1)?.l.text;
  if (kind === undefined && named && titleWords) {
    const places = titles.map(({ l, at }) => ({ box: l.box ?? null, own: l.box ?? null, at, letter: l.box ? l.box.y1 - l.box.y0 : 0 }));
    if (await witness("title", null, titleWords, 1, places, (c) => (saysTitle(c) ? "same" : "unclear"))) kind = true;
  }
  // Another paper's title, copied by the AI, settles it. Without one, it has to say twice that this isn't the paper.
  const theirs = r.passes.flatMap((p, at) => { const l = otherTitle(paper, p); return l ? [{ text: l.text, box: l.box ?? null, own: l.box ?? null, at, letter: l.box ? l.box.y1 - l.box.y0 : 0 }] : []; });
  if (kind === undefined && mayBeNo && theirs.length && await witness("title", null, theirs.at(-1)!.text, 1, theirs, (c) => (paper.notPaper?.test(flat(c)) || theirs.some((x) => letters(x.text) === letters(c)) ? "same" : "unclear"))) kind = false;
  if (kind === undefined && mayBeNo && !theirs.length) {
    // The tallest line at the top is that paper's own title. When the AI copies the very same words, the paper is called something else.
    const heads = r.passes.flatMap((p, at) => { const l = heading(p); return l?.box ? [{ text: l.text, box: l.box, own: l.box, at, letter: l.box.y1 - l.box.y0 }] : []; }), head = heads.at(-1)?.text ?? "", agreed = heads.filter((h) => letters(h.text) === letters(head)).length >= 2;
    if (agreed && await witness("title", null, head, 1, heads, (c) => (letters(c) === letters(head) ? "same" : "unclear"))) kind = false;
  }
  // Another kind of paper can carry the same labelled boxes, such as a permit with a Coggins date on it. Then its own big name must be read alike by two passes and
  // copied by the AI, and the AI must also say twice that this isn't the paper.
  const names = kind === undefined && !mayBeNo && !titles.length ? r.passes.flatMap((p, at) => { const l = ownName(paper, p); return l?.box ? [{ text: l.text, box: l.box, own: l.box, at, letter: l.box.y1 - l.box.y0 }] : []; }) : [], name = names.at(-1)?.text ?? "";
  const alike = names.filter((n) => letters(n.text) === letters(name)), called = alike.length >= 2 && alike.length >= 2 * (names.length - alike.length) && Boolean(await witness("title", null, name, 1, alike, (c) => (letters(c) === letters(name) ? "same" : "unclear")));
  if (kind === undefined && (mayBeNo || called)) for (let i = 0; i < 3 && noes < 2 && time(); i++) {
    const again = (await ask("whole paper, again", "title", wholeTask({ ...paper, fields: [] }), wholeForm({ ...paper, fields: [] }), whole(i % 2 === 0)))?.seen as WholeSeen | undefined;
    if (again?.is_it === false && !saysTitle(again.title)) noes++;
  }
  if (kind === undefined && (mayBeNo || called) && noes >= 2) kind = false;

  // The paper has one date with a label the reader doesn't know, and no date for a field it needs. The AI says what the label means, the same twice running with the answers in another order.
  // It judges the label only: the date itself still needs both witnesses.
  const open1 = kind === false ? [] : paper.fields.filter((f) => f.type === "date" && !f.optional && !proven[f.key] && print[f.key]!.state !== "value" && !print[f.key]!.found.length), over = open1.length === 1 ? leftOver(paper, r.passes) : null;
  if (over) {
    const f = open1[0]!, list = [f.ask, ...paper.fields.filter((o) => o !== f && o.type === "date").map((o) => o.ask), ...OTHER_DATES];
    let right = 0;
    for (let turn = 0; turn < 3 && right < 2 && time(); turn++) {
      const k = (turn * 2 + 1) % list.length, options = [...list.slice(k), ...list.slice(0, k)], got = await ask(`what the label means, ${turn + 1}`, f.key, meaningTask(paper, over.label, options), Pick, [{ type: "text", text: `The label: "${over.label}"` }] as Content);
      const ok = got && options[LETTERS.indexOf(got.seen.letter || "?")] === f.ask;
      if (got) got.look.says = ok ? "same" : "other";
      right = ok ? right + 1 : 0;
    }
    if (right === 2) {
      print[f.key] = { state: "value", words: over.found.at(-1)!.words, value: over.found[0]!.value, need: 1, found: over.found };
      // That was the only date nobody could explain, so a second date without a label and without a trace isn't there.
      for (const o of paper.fields) if (o !== f && o.type === "date" && print[o.key]!.state === "unsure" && !print[o.key]!.found.length && !r.passes.some((p) => labelPrinted(o, p, paper))) print[o.key] = { ...print[o.key]!, state: "absent" };
    }
  }

  // 3. Each field by itself, until it is proven.
  if (kind !== false) for (const f of paper.fields) {
    const p = print[f.key]!, said = f.key;
    if (proven[said]) continue;
    if (p.state === "value") {
      const how = await witness(said, f, p.words, p.need, p.found, (c) => { const is = compare(f, c, p.words); return is === "other" || is === "part" ? `${is} ${f.type === "date" ? c.match(ANY_DATE)?.[0] ?? c.slice(0, 40) : f.type === "number" ? c.match(NUMBER)?.at(-1) ?? "" : letters(c).slice(0, 40)}` : is; });
      if (typeof how === "string") proven[said] = { words: p.words, value: p.value, how };
      else if (how) { const value = valueOf(f, how.words); if (value) proven[said] = { words: how.words, value, how: "copied" }; }
    } else if (p.state === "blank") {
      let blanks = first?.[f.key] === "" ? 1 : 0;
      const spots = p.found.filter((x) => r.greys[x.at] && x.label), rest = (c: string) => letters(c) === "" || (f.label.test(flat(c).trim()) && letters(flat(c).trim().replace(f.label, "")) === "");
      for (let i = 0; i < 4 && blanks < 2 && time(); i++) {
        const s = spots[i % Math.max(1, spots.length)], g = s && r.greys[s.at], b = s?.label && g ? { ...s.label, x1: Math.min(g.width, s.label.x1 + (s.label.y1 - s.label.y0) * 14) } : null;
        const got = await ask(`the empty box, ${i + 1}`, said, pieceTask(), Words, g && b ? picture(await cutOut(g, b, { room: 0.7, letter: s.letter, size: [70, 48][i % 2]! })) : whole());
        if (got && rest(got.seen.words)) { blanks++; got.look.says = "same"; }
      }
      if (blanks >= 2) proven[said] = { words: "", value: "", how: "empty" };
    } else if (p.state === "ticks" && p.boxes && p.at !== undefined) {
      if (await marks(said, p.boxes, p.value, p.at)) proven[said] = { words: p.words, value: p.value, how: "marked" };
    } else if (p.state === "absent") {
      // Not printed, says the text reader. The AI has to find nothing either, twice on the whole paper.
      let nothing = 0;
      for (let i = 0; i < 4 && nothing < 2 && time(); i++) {
        if (f.optional && !claims[said]) { nothing = 2; break; }
        const got = await ask("is it there at all", said, isItThereTask(f), Words, whole(i % 2 === 0));
        // A date that the text reader found on every good pass beside a label of its own, such as the day of the report, is no answer either.
        if (got && (!letters(got.seen.words) || (f.type === "date" && explained(paper, r.passes, got.seen.words)))) { nothing++; got.look.says = "same"; }
      }
      if (nothing >= 2) { if (f.optional) proven[said] = { words: "", value: "", how: "not printed" }; else missing.push(said); }
    }
  }

  /** The dark dots were counted by the code. The AI must see the same: one box at a time, or left against right both ways round. */
  async function marks(about: string, boxes: { value: string; box: Box }[], value: string, at: number): Promise<boolean> {
    const g = r.greys[at]!, on = boxes.find((b) => b.value === value)!, off = boxes.filter((b) => b.value !== value);
    let single = true;
    for (const b of [on, ...off]) {
      if (!single || !time()) { single = false; break; }
      const got = await ask("one tick box", about, markTask(), Mark, picture(await cutOut(g, b.box, { room: 0.35, letter: b.box.y1 - b.box.y0, size: 220 }))), says = got?.seen.inside ?? "";
      single = b === on ? /^mark/.test(says) : /^empty|^blank/.test(says);
      if (got) got.look.says = single ? "same" : "other";
    }
    if (single) return true;
    for (const b of off) for (const left of [true, false]) {
      if (!time()) return false;
      const got = await ask("two tick boxes", about, sideTask(), Side, picture(await sideBySide(g, left ? [on.box, b.box] : [b.box, on.box]))), ok = got?.seen.side === (left ? "left" : "right");
      if (got) got.look.says = ok ? "same" : "other";
      if (!ok) return false;
    }
    return true;
  }

  const open = kind === false ? [] : [...(kind === undefined ? ["kind"] : []), ...paper.fields.map((f) => f.key).filter((k) => !proven[k] && !missing.includes(k))];
  return {
    paper: paper.id, state: open.length ? ("working" as const) : missing.length ? ("not on the paper" as const) : ("proven" as const), kind, open, notOnPaper: missing, fields: proven, looks, textMs: r.textMs,
    printed: r.passes.map((p) => p.map((l) => l.text)), prints: Object.fromEntries(Object.entries(print).map(([k, p]) => [k, `${p.state} ${p.words}`])),
  };
}
/** The value of a proven field, "" when the paper leaves it open, null when it isn't proven. */
export const valueIn = (fields: Record<string, Proof>, key: string) => { const p = fields[key]; return p ? (settled(p.value) ? p.value : "") : null; };
