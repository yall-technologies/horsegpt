import type { Box, Field, Line, Paper, Part, Printed } from "./shape";
import { ANY_DATE, dateOf, flat, letters, named, NUMBER, valueOf } from "./values";

// Test copy only, never merged. Pure: finds a field on one pass of the plain text reader by its printed label.
export type Found = { words: string; value: string; box: Box | null; letter: number; label: Box | null; own: Box | null };
const partsOf = (l: Line): Part[] => l.parts ?? [{ text: l.text, x0: 0, x1: 0 }];
const HAS_DATE = new RegExp(ANY_DATE.source, "i");
const join = (...b: (Box | null | undefined)[]): Box | null => { const g = b.filter((x): x is Box => !!x); return g.length ? { x0: Math.min(...g.map((x) => x.x0)), y0: Math.min(...g.map((x) => x.y0)), x1: Math.max(...g.map((x) => x.x1)), y1: Math.max(...g.map((x) => x.y1)) } : null; };
const boxOf = (l: Line | undefined, p: Part | undefined): Box | null => (l?.box && p ? { x0: p.x0, x1: p.x1, y0: l.box.y0, y1: l.box.y1 } : null);

/** Where some of a part's words stand: from the first to the last word that holds them. */
function valueBox(line: Line, part: Part, words: string): Box | null {
  const want = words.trim().split(/\s+/), all = part.words;
  if (!all || !line.box) return boxOf(line, part);
  for (let i = 0; i + want.length <= all.length; i++) if (want.every((w, k) => all[i + k]!.text.includes(w))) return { x0: all[i]!.x0, x1: all[i + want.length - 1]!.x1, y0: line.box.y0, y1: line.box.y1 };
  return boxOf(line, part);
}

/** The part of the next line up (-1) or down (1) that stands right against this one, as in a form with small labels over the values. */
function touching(page: Printed, i: number, part: Part, way: -1 | 1): { line: Line; part: Part } | null {
  const here = page[i]?.box, next = page[i + way], there = next?.box;
  if (!next || !here || !there) return null;
  const gap = way < 0 ? here.y0 - there.y1 : there.y0 - here.y1;
  if (gap > Math.max(here.y1 - here.y0, there.y1 - there.y0)) return null;
  const p = next.parts?.find((q) => q.x0 < part.x1 && q.x1 > part.x0);
  return p ? { line: next, part: p } : null;
}
export const isLabel = (f: Field, text: string) => { const t = flat(text); return f.label.test(t) && !f.notLabel?.test(t); };
/** Any label this kind of paper is known to have, asked for or not. */
const anyLabel = (paper: Paper, text: string) => { const t = flat(text).trim(); return paper.fields.some((f) => f.label.test(t) || (f.type !== "choice" && f.notLabel?.test(t))) || Boolean(paper.otherLabels?.test(t)); };

/** Only a label, and not a value that happens to hold such a word, as in "Sample positive". */
const bareLabel = (paper: Paper, text: string) => anyLabel(paper, text) && text.trim().split(/\s+/).length <= 4 && !/[\d,;]/.test(text) && !paper.fields.some((f) => f.choices && named(f, text).length);
/** The same page with words that run on over two or more lines of one box put together again: "Date of / sample" beside "September 15 / 2026". A line that starts a label of its own is never joined on. */
export function unwrapped(paper: Paper, page: Printed): Printed {
  type Cell = Box & { text: string; words: NonNullable<Part["words"]>; h: number; last: Box };
  const cells: Cell[] = []; let joined = false;
  for (const l of page) for (const p of partsOf(l)) {
    const b = boxOf(l, p);
    if (!b) return page;
    // The first word tells the height: on a paper that lies a little askew, a long line's box is much taller than its letters.
    const w = p.words?.[0], one = w ? { ...b, y0: w.y0, y1: w.y1 } : b, h = one.y1 - one.y0, up = cells.findLast((c) => {
      const tall = Math.min(h, c.last.y1 - c.last.y0), gap = one.y0 - c.last.y1, over = Math.min(b.x1, c.x1) - Math.max(b.x0, c.x0);
      return gap > -tall * 0.3 && gap < tall * 0.75 && over > 0 && Math.abs(b.x0 - c.x0) < tall;
    });
    // Two label words above each other are one label when the value stands beside them, halfway: "Date of / sample".
    const halfway = up && page.some((o) => partsOf(o).some((q) => q.x0 > Math.max(up.x1, b.x1) && o.box && (o.box.y0 + o.box.y1) / 2 > (up.last.y0 + up.last.y1) / 2 + h * 0.2 && (o.box.y0 + o.box.y1) / 2 < (b.y0 + b.y1) / 2 - h * 0.2));
    // A box with a label of its own beside it is no second line of the box above.
    const mate = partsOf(l)[partsOf(l).indexOf(p) - 1], owned = !halfway && mate && bareLabel(paper, mate.text) && !/^[a-z]/.test(mate.text);
    if (up && !owned && !/:/.test(p.text) && (halfway || /^[a-z]/.test(p.text) || !bareLabel(paper, p.text)) && !(HAS_DATE.test(up.text) && HAS_DATE.test(p.text))) { joined = true; Object.assign(up, { text: `${up.text} ${p.text}`, words: [...up.words, ...(p.words ?? [])], x0: Math.min(up.x0, b.x0), x1: Math.max(up.x1, b.x1), y1: b.y1, last: one }); }
    else cells.push({ ...b, text: p.text, words: [...(p.words ?? [])], h, last: one });
  }
  if (!joined) return page;
  const rows: Cell[][] = [];
  for (const c of cells.sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) { const row = rows.at(-1), a = row?.[0]; if (a && Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0) > Math.min(a.y1 - a.y0, c.y1 - c.y0) * 0.5) row!.push(c); else rows.push([c]); }
  return rows.map((row) => { row.sort((a, b) => a.x0 - b.x0); return { text: row.map((c) => c.text).join(" "), parts: row.map(({ text, x0, x1, words }) => ({ text, x0, x1, words })), box: { x0: Math.min(...row.map((c) => c.x0)), x1: Math.max(...row.map((c) => c.x1)), y0: Math.min(...row.map((c) => c.y0)), y1: Math.max(...row.map((c) => c.y1)) }, letter: Math.min(...row.map((c) => c.h)) }; });
}
type Named = { line: Line; part: Part; words: string; from: { text: string; box: Box | null } | null };
/** Every date or number (or whatever `value` finds) with the words that name it: before it, in the box beside it, or right on top of it. */
function namedValues(paper: Paper, page: Printed, value: RegExp): Named[] {
  return page.flatMap((line, i) => partsOf(line).flatMap((part, at, parts) => [...part.text.matchAll(value)].map((m, nth, all): Named => {
    const own = part.text.slice(nth ? all[nth - 1]!.index + all[nth - 1]![0].length : 0, m.index), beside = parts[at - 1], above = line.parts ? touching(page, i, part, -1) : page[i - 1] ? { line: page[i - 1]!, part: partsOf(page[i - 1]!)[0]! } : null;
    // In a grid with labels on top, what stands beside a value is the next value, even when it holds a label's word, as a horse called Blood Money does.
    const over = beside && line.parts ? touching(page, i, beside, -1) : null, grid = over && above && over.part !== above.part && anyLabel(paper, over.part.text) && anyLabel(paper, above.part.text);
    const left = !grid && beside && !HAS_DATE.test(beside.text) && /[a-z]{3}/i.test(beside.text) ? { text: beside.text, box: boxOf(line, beside) } : null, top = above ? { text: above.part.text, box: boxOf(above.line, above.part) } : null;
    // In a form with small labels on top, what stands beside a value is another value. So a known label on top wins from unknown words beside it.
    const from = /[a-z]{3}/i.test(own) ? { text: own, box: null } : left && (!top || anyLabel(paper, left.text) || !anyLabel(paper, top.text)) ? left : top;
    return { line, part, words: m[0], from };
  })));
}
/** A date or a number is found first, then the words that name it. */
const byValue = (paper: Paper, f: Field, page: Printed): Found[] => namedValues(paper, page, f.type === "date" ? ANY_DATE : NUMBER).flatMap(({ line, part, words, from }) => {
  const value = valueOf(f, words);
  return value && from && isLabel(f, from.text) ? [{ words, value, box: join(boxOf(line, part), from.box), own: valueBox(line, part, words), label: from.box, letter: line.letter ?? (line.box ? line.box.y1 - line.box.y0 : 0) }] : [];
});
/** Words are found by their label, which stands at the start: beside it, or right under it. */
function byLabel(paper: Paper, f: Field, page: Printed): Found[] {
  const out: Found[] = [], title = titleOf(paper, page);
  for (const [i, line] of page.entries()) for (const [at, part] of partsOf(line).entries()) {
    const m = f.label.exec(flat(part.text));
    if (!m || m.index > 0 || f.notLabel?.test(flat(part.text)) || line === title) continue;
    const rest = part.text.slice(m[0].length).replace(/^[^\p{L}\d+]*:?\s*/u, ""), after = partsOf(line).slice(at + 1), stop = after.findIndex((p, n) => /:\s*$/.test(p.text) || bareLabel(paper, p.text) || (n + rest.length > 0 && (/^[^:]{3,30}:\s/.test(p.text) || Boolean(paper.otherLabels?.test(flat(p.text))) || paper.fields.some((o) => o !== f && (f.choices ? o.type === "date" && HAS_DATE.test(p.text) && isLabel(o, p.text) : o.label.exec(flat(p.text))?.index === 0))))), beside = stop < 0 ? after : after.slice(0, stop);
    let words = [rest, ...beside.map((p) => p.text)].join(" ").trim(), box = join(boxOf(line, part), ...beside.map((p) => boxOf(line, p))), own = join(rest ? valueBox(line, part, rest) : null, ...beside.map((p) => boxOf(line, p)));
    // A row of small labels with the values right under them: what stands beside a label there is the next label.
    const under = rest ? null : touching(page, i, part, 1), heads = under && after[0] && anyLabel(paper, after[0].text) && !anyLabel(paper, under.part.text) && touching(page, i, after[0], 1);
    if (!words || heads) {
      if (under && !bareLabel(paper, under.part.text)) { words = under.part.text; own = boxOf(under.line, under.part); box = join(box, own); }
    }
    // What is left of a label that was read badly, as in "of test Negative", is no part of a result.
    if (f.choices) words = words.replace(/^(?:(?:of|the|test|tests|is|was|de|la|prueba)\b[\s:]*)+/i, "");
    out.push({ words, value: valueOf(f, words) ?? "", box, own, label: valueBox(line, part, part.text.slice(0, m[0].length)), letter: line.letter ?? (line.box ? line.box.y1 - line.box.y0 : 0) });
  }
  return out;
}
/** Every place on this pass that is this field, by its label. */
/** Two labels that ran into one piece, as in "Laboratory: Example Lab Test results: Negative", taken apart before the second one. */
export const apart = (paper: Paper, page: Printed): Printed => page.map((l) => {
  if (!l.parts?.some((p) => (p.text.match(/:/g)?.length ?? 0) > 1)) return l;
  return { ...l, parts: l.parts.flatMap((p) => {
    const out: Part[] = [], add = (words: NonNullable<Part["words"]>) => { if (words.length) out.push({ text: words.map((w) => w.text).join(" "), x0: words[0]!.x0, x1: words.at(-1)!.x1, words }); };
    let from = 0; const all = p.words ?? [];
    for (const [i, w] of all.entries()) {
      if (!/:$/.test(w.text) || !all.slice(from, i).some((x) => /:$/.test(x.text))) continue;
      for (let k = i; k > Math.max(from, i - 4); k--) { const label = all.slice(k, i + 1).map((x) => x.text).join(" "); if (anyLabel(paper, label)) { while (k > from + 1 && i - k < 3 && anyLabel(paper, `${all[k - 1]!.text}:`) && !/:$/.test(all[k - 1]!.text)) k--; add(all.slice(from, k)); from = k; break; } }
    }
    add(all.slice(from));
    return out.length > 1 ? out : [p];
  }) };
});
const findOn = (paper: Paper, f: Field, page: Printed) => (f.type === "date" || f.type === "number" ? byValue(paper, f, page) : byLabel(paper, f, page));
/** On the lines as they stand, and with run-on lines put together. Words that go on over the next line count whole: "Negative, not" and "Negative" are half of what a box may say. */
export function find(paper: Paper, f: Field, page: Printed): Found[] {
  const plain = findOn(paper, f, apart(paper, page)), whole = unwrapped(paper, page);
  if (whole === page) return plain;
  const more = findOn(paper, f, whole);
  if (f.type === "date" || f.type === "number") return plain.length ? plain : more;
  return more.length && (!plain.some((x) => x.words) || more.some((m) => plain.some((x) => x.words && m.words.length > x.words.length && letters(m.words).startsWith(letters(x.words))))) ? more : plain;
}
/** The label is printed, whether or not a value could be read beside it. */
export const labelPrinted = (f: Field, page: Printed, paper?: Paper) => [...page, ...(paper ? unwrapped(paper, page) : [])].some((l) => partsOf(l).some((p) => { const t = flat(p.text); return (f.alone ?? f.label).test(t) && !f.notLabel?.test(t); }));
/** Every date on this pass, whatever it is called. */
export const allDates = (page: Printed) => page.flatMap((l) => [...l.text.matchAll(ANY_DATE)].map((m) => m[0]));

/** How much a part of a line says besides the choices: tick boxes stand alone, a sentence that mentions them does not. */
const besides = (f: Field, text: string) => text.split(/\s+/).filter((w) => !named(f, w).length && !f.label.test(flat(w))).join("").replace(/[^\p{L}]/gu, "").length;
/** Tick boxes: more than one choice is printed beside or under the label (anywhere, when no label was read), so the words alone settle nothing. */
export function choiceWords(paper: Paper, f: Field, page: Printed): { value: string; word: Box }[] {
  if (!f.choices) return [];
  const labels = byLabel(paper, f, page).map((l) => l.label), near = (l: Line) => !labels.length || labels.some((b) => b && l.box && l.box.y1 > b.y0 - (b.y1 - b.y0) * 0.5 && l.box.y0 < b.y1 + (b.y1 - b.y0) * 8);
  const words = page.filter(near).flatMap((line) => partsOf(line).flatMap((p) => (besides(f, p.text.slice(f.label.exec(flat(p.text))?.index === 0 ? f.label.exec(flat(p.text))![0].length : 0)) > 8 ? [] : (p.words ?? []).flatMap((w) => { const n = named(f, w.text); return n.length === 1 && letters(w.text).length < 14 ? [{ value: n[0]!, word: w as Box }] : []; }))));
  return new Set(words.map((w) => w.value)).size > 1 ? words : [];
}
/** A PDF's own words may hold the mark itself, as in "[x] Negative [ ] Positive". Null when no marks are printed; "" when they settle nothing. */
export function markedInText(f: Field, text: string): string | null {
  const marks = [...text.matchAll(/(☒|☑|✓|✔|✗|✘|\[\s*x\s*\]|\(\s*x\s*\))|(☐|□|\[\s*\]|\(\s*\))/gi)];
  if (!marks.length) return null;
  const on = marks.flatMap((m, i) => (m[1] ? named(f, text.slice(m.index + m[0].length, marks[i + 1]?.index).trim()) : []));
  return on.length === 1 ? on[0]! : "";
}
/** The page also says the value that rules out the good one, and not only in a general sentence. */
export const alsoSays = (f: Field, page: Printed) => Boolean(f.notWhile && page.some((l) => f.means?.(l.text) === f.notWhile!.alsoSays && !f.notWhile!.onlyTalk?.test(flat(l.text))));

/** The tallest line in the top half: what this paper is called, whatever kind it is. */
export const heading = (page: Printed) => page.slice(0, Math.max(3, page.length / 2)).filter((l) => letters(l.text).length >= 6).sort((a, b) => ((b.box?.y1 ?? 0) - (b.box?.y0 ?? 0)) - ((a.box?.y1 ?? 0) - (a.box?.y0 ?? 0)))[0] ?? null;
/** Papers with a name of their own, whatever they mention. */
const OTHER_NAMES = /bill of sale|contract|agreement|receipt|invoice|statement|\bentry\b|application|passport|pedigree|prescription/;
const tall = (l: Line) => (l.box ? l.box.y1 - l.box.y0 : 0);
/** The title names this paper, and says little else. A row of a form is no title: it has more than one box, or stands lower down in smaller letters. A big title with a wide gap in it, where a sign such as "&" was missed, may hold nothing but title words. */
export const titleOf = (paper: Paper, page: Printed) => page.find((l, i) => {
  if (!paper.title.test(flat(l.text)) || HAS_DATE.test(l.text) || i > Math.max(3, page.length / 2)) return false;
  const rest = flat(l.text).replace(paper.titleWords, "").replace(/[^a-z]/g, "").length;
  return partsOf(l).length === 1 ? (i < 4 || tall(l) >= tall(heading(page) ?? l) * 0.9) && rest <= 10 : l === heading(page) && rest === 0;
}) ?? null;
/** The big line on top when it names a paper of its own, not a lab, a clinic or a place: clearly larger than the rest, and without a word of this paper's title. */
export function ownName(paper: Paper, page: Printed): Line | null {
  const l = heading(page), all = page.map(tall).sort((a, b) => a - b), usual = all[Math.floor(all.length / 2)] ?? 0;
  return l && page.length >= 3 && tall(l) >= usual * 1.2 && letters(l.text).length >= 8 && !paper.title.test(flat(l.text)) && (/\b(?:report|record|certificate|permit|form|agreement|contract|results?)\b/.test(flat(l.text)) || !/\b(?:laboratory|laboratorio|lab(?=$|\s*$)|center|centre|clinic|hospital|county|university|department|state of|inc|llc|association|registry|services?)\b/.test(flat(l.text).trim())) ? l : null;
}
/** The paper's name is somewhere on the page, as a title or not. */
export const mentions = (paper: Paper, page: Printed) => page.some((l) => paper.title.test(flat(l.text)));
const LIKE_DATE = new RegExp(`${ANY_DATE.source}|${/\d+\s?[/.-]\s?\d+\s?[/.-]\s?\d+|\b\d{1,2},? (?:19|20)\d\d\b/.source}`, "gi");
/** Dates (or bits that look like one) that no known label explains on any pass. While there are any, nothing may be called "not on the paper". */
export function unexplained(paper: Paper, passes: Printed[]): string[] {
  const all = passes.map((page) => unwrapped(paper, page)).flatMap((page, at) => namedValues(paper, page, LIKE_DATE).map(({ words, from }) => ({ day: dateOf(words) ?? words, at, known: anyLabel(paper, from?.text ?? "") })));
  const known = new Set(all.filter((d) => d.known).map((d) => d.day));
  // With four passes or more, rubbish that only one of them saw doesn't count.
  return [...new Set(all.map((d) => d.day))].filter((d) => !known.has(d) && (passes.length < 4 || new Set(all.filter((x) => x.day === d).map((x) => x.at)).size > 1));
}
/** The words are one date, and two passes or more found it beside a known label that isn't asked about, never without one. */
export function explained(paper: Paper, passes: Printed[], words: string): boolean {
  const days = [...new Set([...words.matchAll(ANY_DATE)].map((m) => dateOf(m[0])))], day = days.length === 1 ? days[0] : null;
  if (!day || unexplained(paper, passes).length) return false;
  const seen = passes.map((page) => namedValues(paper, unwrapped(paper, page), ANY_DATE).filter((x) => dateOf(x.words) === day));
  return seen.filter((s) => s.length && s.every((x) => paper.fields.some((o) => o.type === "date" && o.notLabel?.test(flat(x.from?.text ?? ""))))).length >= 2;
}
/** The one date with a label nobody told the reader about: seen alike by two passes, with no other date left unexplained. The AI is asked what its label means. */
export function leftOver(paper: Paper, passes: Printed[]): { label: string; found: (Found & { at: number })[] } | null {
  const days = unexplained(paper, passes);
  if (days.length !== 1) return null;
  const all = passes.flatMap((page, at) => { const seen = (p: Printed) => namedValues(paper, p, ANY_DATE).filter((x) => dateOf(x.words) === days[0] && x.from && letters(x.from.text).length >= 3 && x.from.text.length <= 40), here = seen(page); return (here.length ? here : seen(unwrapped(paper, page))).map((x) => ({ ...x, at })); });
  const label = all.at(-1)?.from?.text ?? "", same = all.filter((x) => letters(x.from!.text) === letters(label));
  if (new Set(same.map((x) => x.at)).size < 2) return null;
  return { label, found: same.map(({ line, part, words, from, at }) => ({ words, value: days[0]!, box: join(boxOf(line, part), from!.box), own: valueBox(line, part, words), label: from!.box, letter: line.letter ?? (line.box ? line.box.y1 - line.box.y0 : 0), at })) };
}
export const otherTitle = (paper: Paper, page: Printed) => page.find((l) => paper.notPaper?.test(flat(l.text)) || (l === heading(page) && !paper.title.test(flat(l.text)) && OTHER_NAMES.test(flat(l.text)))) ?? null;
/** Enough was read off the paper to say what is NOT on it. */
export const readable = (page: Printed) => page.reduce((n, l) => n + l.text.replace(/[^\p{L}]/gu, "").length, 0) >= 60;
