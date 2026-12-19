// Which setup question comes next, and the summary at the end.
import { LEVELS } from "../config/setup-choices";
import { a, addingHorse, displayName, done, events, farmName, firstLeveled, forFun, has, heldAtFarm, list, one, otherLeveled, ownsHorses } from "./setup-helpers";
import { QUESTIONS } from "./setup-questions";
import type { Answer, Ctx, Question, SectionKey } from "./setup-types";

export const CAP = 8;

// Next question to ask, the count so far, and the rough total ("Question 4 of about 7").
// prefer: a question the person asked to answer from the "Add later" list (asked next, even past the cap).
export function plan(c: Ctx, opts: { prefer?: string | null; finishing?: boolean } = {}) {
  const eligible = QUESTIONS.filter((q) => q.asks(c));
  let counted = 0;
  let next: Question | null = null;
  const later: Question[] = [];
  const preferred = opts.prefer ? eligible.find((q) => q.id === opts.prefer && !done(c, q.id)) : undefined;
  for (const q of eligible) {
    if (done(c, q.id)) {
      if (!q.followUp) counted++;
      if (c.skipped.includes(q.id)) later.push(q);
      continue;
    }
    if (!opts.finishing && !next && !preferred && (q.followUp || counted < CAP)) { next = q; continue; }
    if (!q.followUp) later.push(q);
  }
  if (preferred && !opts.finishing) next = preferred;
  const total = Math.max(1, Math.min(CAP, eligible.filter((q) => !q.followUp).length));
  const position = Math.max(1, Math.min(total, counted + (next && !next.followUp ? 1 : 0)));
  // Over-cap and skipped questions, and other associations' levels, are offered on the review as "Add later".
  const rows: { label: string; id: string | null }[] = [];
  for (const q of later) if (q.id !== next?.id && !rows.some((r) => r.label === q.laterLabel(c))) rows.push({ label: q.laterLabel(c), id: q.id });
  for (const x of otherLeveled(c)) rows.push({ label: LEVELS[x]?.label ?? x, id: null });
  if (ownsHorses(c)) rows.push({ label: "More horses", id: null });
  return { next, position, total, later: rows };
}

export const answerText = (v: Answer | undefined) => (v === undefined ? null : Array.isArray(v) ? v.join(", ") : v);

// The profile as it fills in, by section (right-hand panel and the review).
export function summary(c: Ctx): { key: SectionKey; rows: [string, string | null][] }[] {
  const t = (id: string) => answerText(c.answers[id]) ?? (c.skipped.includes(id) ? "Add later" : null);
  const out: { key: SectionKey; rows: [string, string | null][] }[] = [];
  const competes = one(c, "R2") === "A different name" ? t("R2n") : one(c, "R2") === "Yes, that's it" || one(c, "R2") === "My own name" ? `Own name, ${displayName(c)}` : t("R2");
  out.push({ key: "you", rows: [
    ["Name", displayName(c)],
    ...(has(c, "rider") ? [["Competes as", competes] as [string, string | null]] : []),
    ["Home", [c.town, c.state].filter(Boolean).join(", ") || null],
    ...(one(c, "R0") === "I'm a parent setting up my child's account" ? [["Account", "Parent-managed (under 13)"] as [string, string | null]] : []),
  ] });
  if (has(c, "rider") || has(c, "trainer")) {
    const lvl = firstLeveled(c);
    out.push({ key: "riding", rows: [
      ["Events", forFun(c) ? "Just ride for fun" : answerText([...list(c, "R1"), ...list(c, "T2")].filter((x) => x !== "Other (type it)")) || t("R1") || t("T2")],
      ["Associations", t("R3")],
      ...(lvl && LEVELS[lvl] ? [[LEVELS[lvl].label, t("R4")] as [string, string | null]] : []),
      ...(has(c, "rider") && !has(c, "owner") ? [["Horses you ride", String(one(c, "R5") ?? "").startsWith("Mine") ? "Your own" : t("R5")] as [string, string | null]] : []),
    ] });
  }
  if (has(c, "farm")) out.push({ key: "farm", rows: [
    // Only a typed name is a name: a chip like "It has its own name" must never show as the farm's name.
    ["Name", farmName(c) ?? (one(c, "F1") ? "No name yet" : t("F1"))],
    ["What happens there", t("F2")],
    ["Town", one(c, "F3") === "Different town" ? t("F3n") : one(c, "F3") === "Yes" ? `${[c.town, c.state].filter(Boolean).join(", ")} (your home town)` : t("F3")],
    ["Who can find it", one(c, "F4") === "Yes, members can find it" ? "Members" : one(c, "F4") ? "Only you (private)" : t("F4")],
  ] });
  if (has(c, "breeder")) out.push({ key: "breeding", rows: [["Program", t("B1")], ["Stallion", t("B2")], ["Stands at", t("B3")], ["Bloodlines", t("B4")]] });
  if (has(c, "trainer")) out.push({ key: "training", rows: [["Outside horses", t("T1")], ["Services", t("T3")], ["Trains as", t("T4")]] });
  if (has(c, "owner") || addingHorse(c) || has(c, "rider")) {
    const h = one(c, "O2a");
    out.push({ key: "horses", rows: [
      ...(has(c, "owner") ? [["How many", t("O1")] as [string, string | null]] : []),
      ["First horse", h ? [h, answerText(a(c, "O2b")), answerText(a(c, "O2c")), farmName(c) ? `lives at ${farmName(c)}` : answerText(a(c, "O3"))].filter(Boolean).join(" · ") : t("O2") ?? t("O2a")],
    ] });
  }
  if (has(c, "producer")) out.push({ key: "events", rows: [["Name", t("P1")], ["Kind", t("P2")], ["Sanctioned by", t("P3")], ["Held at", heldAtFarm(c) ? `At ${farmName(c)}` : t("P4")]] });
  if (has(c, "business")) out.push({ key: "business", rows: [
    ["Kind", t("X1")], ["Name", one(c, "X2") === "Yes, same name" ? farmName(c) : one(c, "X2") === "Different name" ? t("X2n") : t("X2")],
    ...(done(c, "X3") ? [["Works", t("X3")] as [string, string | null]] : []), ["Area", t("X4")],
  ] });
  if (has(c, "fan")) out.push({ key: "fan", rows: [["Follows", answerText(events(c)) || t("N1")], ["Favorites", t("N2")], ["Heads-up", t("N3")]] });
  return out;
}

export function sectionQuestionIds(key: SectionKey) {
  return QUESTIONS.filter((q) => q.section === key).map((q) => q.id);
}

export function filledCount(c: Ctx) {
  return Object.keys(c.answers).length;
}
