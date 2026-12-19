import { dollars } from "../dollars.ts";
import { type HorseRecordData, type MediaItem, type OffspringGroup, type PedNode, type PersonLine, type RecordFact, type ResultRow, v, yearOf, SOURCE } from "../extract-core-shared.ts";
import { foaledText } from "../foaled-text.ts";
import { isoDate } from "../iso-date.ts";
import { longDate } from "../long-date.ts";
import { normName } from "../norm-name.ts";
import { ordinal } from "../ordinal.ts";
import { personName } from "../person-name.ts";
import { shortDate } from "../short-date.ts";
import { isIbrPlaceholder, cap, plural, listNames, countLines, uniqueFoals, foalItem, conceptionShort } from "./words.ts";
import type { Scene } from "./scene.ts";
import type { Tally } from "./tally.ts";
import type { PersonTally } from "./person-tally.ts";
import type { addAncestorLines } from "./ancestor-lines.ts";
import type { laterResults } from "./later-results.ts";

// The draft horse page (everything assumed yes; applyDecisions takes out what the member skips) and its counts.
export function draftPage(s: Scene, t: Tally, x: { ibr: ReturnType<typeof addAncestorLines>["ibr"]; linkedAnc: ReturnType<typeof addAncestorLines>["linkedAnc"]; people: Map<string, PersonTally>; known: (n: string) => boolean; later: ResultRow[]; earnings: HorseRecordData["earnings"]; unsureForReport: ReturnType<typeof laterResults>["unsureForReport"] }) {
  const { extractions, ctx, h, name, src, sex, pron, foalIso, subjectMatch, regLabel, reg, colorSex, anc, pedMatches, sire, dam, report, reportName, reportIsDam, reportSrc } = s;
  const { creates, links, duplicates, conflicts } = t;
  const { ibr, linkedAnc, people, known, later, earnings, unsureForReport } = x;
  const sireFoals = sire ? (ctx.foals[normName(sire.name)] ?? []) : [];
  const damFoals = dam ? (ctx.foals[normName(dam.name)] ?? []).filter((f) => normName(f.name) !== normName(name)) : [];
  const foalDupes = [...sireFoals, ...damFoals].reduce<Map<string, number>>((m, f) => m.set(normName(f.name), (m.get(normName(f.name)) ?? 0) + 1), new Map());
  const twice = [...foalDupes.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  if (twice.length) duplicates.push({ strong: listNames(twice), rest: twice.length > 1 ? "each listed twice" : "listed twice" });

  // Draft horse page (everything assumed yes; applyDecisions takes out what the member skips).
  const recFacts: RecordFact[] = [
    { label: "Breed", value: v(h.breed) ?? "UNKNOWN", source: src, quote: h.breed.quote, confidence: h.breed.confidence },
    { label: "Color and sex", value: colorSex ? cap(colorSex) : "UNKNOWN", source: src, quote: [h.color.quote, h.sex.quote].filter(Boolean).join(" "), confidence: colorSex ? h.color.confidence : null },
    { label: "Foaled", value: foaledText(v(h.foal_date), foalIso), source: src, quote: h.foal_date.quote, confidence: h.foal_date.confidence },
    { label: regLabel, value: reg ?? "UNKNOWN", source: src, quote: h.reg_no.quote, confidence: h.reg_no.confidence },
    { label: "Foaled in", value: v(h.foaled_in) ?? "UNKNOWN", source: src, quote: h.foaled_in.quote, confidence: h.foaled_in.confidence },
    { label: "Bred by", value: v(h.conception) ? conceptionShort(v(h.conception)!, false) : "UNKNOWN", source: src, quote: h.conception.quote, confidence: h.conception.confidence },
  ];
  const pedigree: PedNode[] = anc.map((a) => {
    const m = pedMatches.get(a.path)!;
    const year = isIbrPlaceholder(a) ? null : a.year;
    const descr = a.path === "D" ? [m.registryColor && m.registrySex ? cap(`${m.registryColor} ${m.registrySex}`) : null, year].filter(Boolean).join(" · ") : year ?? "";
    return {
      path: a.path, name: a.name, regNo: a.reg_no, year,
      detail: descr,
      status: m.status === "new" ? "new" : "linked",
    };
  });
  const conflictBits: string[] = [];
  for (const a of anc) {
    const m = pedMatches.get(a.path)!;
    if (m.conflict?.startsWith("foal year")) conflictBits.push(`${a.name}'s foal year (paper ${a.year}, registry ${m.registryYear})`);
    if (m.conflict?.startsWith("spelling")) conflictBits.push(`the spelling ${a.name} (registry: ${m.registryName})`);
  }
  let conflictsNote = conflictBits.length
    ? `Paper and registry disagree on ${plural(conflictBits.length, "thing")}: ${listNames(conflictBits)}. The paper wins here.`
    : null;
  if (ibr.length) {
    const s = `The "(1901)" years on the paper are AQHA placeholders for horses registered as imports (01IBR), so I left them off.`;
    conflictsNote = conflictsNote ? `${conflictsNote} ${s}` : s;
    conflicts.push(`${listNames(ibr.map((a) => normName(a.name)))} show '(1901)' on the paper, a placeholder year`);
  }
  const riderSpan = (n: string) => {
    const ys = [...(report?.read.placings ?? []).filter((p) => p.rider && normName(personName(p.rider)) === normName(n)).map((p) => yearOf(isoDate(p.date))),
      ...later.filter((r) => r.rider && normName(r.rider) === normName(n)).map((r) => yearOf(r.date))].filter(Boolean).sort() as string[];
    return ys.length ? (ys[0] === ys[ys.length - 1] ? ys[0] : `${ys[0]} to ${ys[ys.length - 1]}`) : "";
  };
  const peopleLines: PersonLine[] = [...people.values()]
    .filter((p) => p.paperRoles.length || (reportIsDam && known(p.name) && p.reportRoles.some((r) => r.role === "rider")))
    .map((p) => ({
      name: p.name,
      role: p.paperRoles.length
        ? cap(p.paperRoles.map((r, i) => (i === 0 ? r : r.replace(/^current /, "current "))).join(" · ")) + (foalIso && p.paperRoles.includes("current owner") ? ` since ${longDate(foalIso)}` : "")
        : `Rode ${pron === "she" ? "her" : "his"} dam ${riderSpan(p.name)}`.trim(),
      linked: known(p.name) || p.paperRoles.length > 0, source: p.sources[0] ?? SOURCE.paper,
    }));
  const media: MediaItem[] = extractions.map((e, i) => ({
    id: `file-${i}`, title: e.read.document_kind === "registration_paper" ? "Registration paper" : e.read.document_kind === "earnings_report" ? `${/equi-?stat/i.test(e.read.document_title) ? "Equistat report" : "Earnings report"}${e.file.pages ? `, ${plural(e.file.pages, "page")}` : ""}` : e.file.name,
    kind: e.file.kind === "pdf" ? "pdf" : e.file.kind === "video" ? "video" : e.file.kind === "photo" ? "photo" : "other",
    path: e.file.path ?? null,
    tags: [
      ...(v(e.read.horse.name) ? [{ kind: "horse" as const, label: v(e.read.horse.name)! }] : []),
      ...(e.read.document_kind === "registration_paper" ? e.read.people.filter((p) => p.role === "breeder").map((p) => ({ kind: "breeder" as const, label: personName(p.name) })) : []),
      ...(e.read.placings.length ? [{ kind: "event" as const, label: plural(new Set(e.read.placings.map((p) => normName(p.show))).size, "show") }] : []),
      ...(e.read.placings.length ? [{ kind: "rider" as const, label: listNames([...new Set(e.read.placings.filter((p) => p.rider).map((p) => personName(p.rider!)))]) }] : []),
    ],
  }));
  const offspring: OffspringGroup[] = [];
  if (sire && sireFoals.length) offspring.push({ title: `Sire: ${sire.name}`, source: SOURCE.registry, note: `${pedMatches.get("S")!.status === "new" ? "New stallion page" : "Stallion page"} · ${plural(uniqueFoals(sireFoals).length + (sireFoals.some((f) => normName(f.name) === normName(name)) ? 0 : 1), "foal")} linked`,
    items: [{ name, detail: yearOf(foalIso) ?? "", money: null }, ...uniqueFoals(sireFoals).filter((f) => normName(f.name) !== normName(name)).map((f) => foalItem(f, ctx))] });
  if (dam && damFoals.length) offspring.push({ title: "Half siblings through his dam".replace("his", pron === "she" ? "her" : "his"), source: SOURCE.registry, note: "",
    items: uniqueFoals(damFoals).map((f) => foalItem(f, ctx)) });

  const possibleForDam = unsureForReport[0];
  const draft: HorseRecordData = {
    name, sex, sources: [src, ...(subjectMatch.status === "linked" || linkedAnc.length ? [SOURCE.registry] : [])],
    facts: recFacts, pedigree, pedigreeSource: src, conflictsNote, people: peopleLines,
    results: [], earnings, laterResults: later,
    question: possibleForDam && reportName ? { id: possibleForDam.id, text: `Our data shows ${possibleForDam.rider} ${possibleForDam.place ? ordinal(possibleForDam.place) : "placed"} at ${possibleForDam.place_name ?? possibleForDam.event}${possibleForDam.date ? ` on ${shortDate(possibleForDam.date)}` : ""}${possibleForDam.money ? ` for ${dollars(possibleForDam.money)}` : ""}. It's not on the report. Was she riding ${reportName}?` } : null,
    offspring, media,
    summary: null,
  };
  const pending = report ? `Still looking up producers for ${plural(new Set(report.read.placings.map((p) => normName(p.show))).size, "show")} on the ${reportSrc!.label.replace(/^From /, "").replace(/ PDF$/, "")} report.` : null;
  const counts = { creates: countLines(creates), links: countLines(links), duplicates: duplicates.length };
  draft.summary = { uploads: extractions.length, ...counts, pending };
  return { draft, counts, pending, media };
}
