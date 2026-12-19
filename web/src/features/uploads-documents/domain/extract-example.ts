// Turns the worked example (design-reset/uploads/extracted.json: SAMPLE NOBLE GROVE's AQHA paper and his dam
// MORNING MESA's Equistat PDF) into the same shapes the live pipeline uses: one FileRead per file plus the
// registry and results lookups. Used by the unit tests and the dev-only mock model. Never used in production.
import { need } from "../../../core/data/need.ts";
import type { Extraction, ExistingRecord, ExistingResult, FactRead, FileRead, MatchContext, RegistryFoal, RegistryHit } from "./extract-core.ts";

type Src = { value: unknown; region?: string; confidence?: number | null; matched_record?: unknown; provenance?: string; [k: string]: unknown };
type Example = {
  files: string[];
  registration_paper: Record<string, Src>;
  equistat_pdf: Record<string, unknown> & { results: Src[]; owners: Src[]; riders: Src[]; earnings_by_year: Record<string, number>; earnings_lifetime: Src };
  registry_backload: Record<string, unknown[]>;
  records: { create: { kind: string; name: string }[] };
};

const PATHS: Record<string, string> = {
  sire: "S", dam: "D", "sire.sire": "SS", "sire.dam": "SD", "dam.sire": "DS", "dam.dam": "DD",
  "sire.sire.sire": "SSS", "sire.sire.dam": "SSD", "sire.dam.sire": "SDS", "sire.dam.dam": "SDD",
  "dam.sire.sire": "DSS", "dam.sire.dam": "DSD", "dam.dam.sire": "DDS", "dam.dam.dam": "DDD",
};
const at = <T,>(o: Record<string, T>, k: string): T => need(o[k], k);
const nth = <T,>(a: T[], i: number): T => need(a[i], `item ${i}`);
const quoted = (region?: string) => /'([^']+)'/.exec(region ?? "")?.[1] ?? null;
const fact = (s: Src | undefined, quote?: string | null): FactRead => ({
  value: s?.value == null ? null : String(s.value),
  confidence: s?.confidence ?? null,
  region: s?.region ?? "",
  quote: quote ?? (s?.value == null ? "" : String(s.value)),
});
const yearFrom = (x: unknown) => (x == null ? null : /(\d{4})/.exec(String(x))?.[1] ?? null);
const blankHorse = () => {
  const f = (): FactRead => ({ value: null, confidence: null, region: "", quote: "" });
  return { name: f(), reg_no: f(), breed: f(), color: f(), sex: f(), foal_date: f(), foaled_in: f(), conception: f() };
};

export function exampleExtractions(ex: Example): Extraction[] {
  const rp = ex.registration_paper;
  const paper: FileRead = {
    document_kind: "registration_paper",
    document_title: String(at(rp, "document_type").value),
    report_date: null,
    readable: (rp.unreadable as unknown as unknown[] | undefined)?.length ? false : true,
    retake_tip: null,
    horse: {
      name: fact(rp["horse.registered_name"]),
      reg_no: fact(rp["horse.reg_no"]),
      breed: fact(rp["horse.breed"], ""),
      color: fact(rp["horse.color"]),
      sex: fact(rp["horse.sex"], String(at(rp, "horse.sex").value).toUpperCase()),
      foal_date: fact(rp["horse.foal_date"], quoted(at(rp, "horse.foal_date").region)),
      foaled_in: fact(rp["horse.state_foaled"]),
      conception: fact(rp["horse.conception"]),
    },
    ancestors: Object.entries(PATHS).filter(([k]) => rp[k]).map(([k, path]) => {
      const s = at(rp, k);
      return {
        path, name: String(s.value), reg_no: s.reg_no == null ? null : String(s.reg_no),
        year: yearFrom(s.foal_year_paper ?? s.foal_year), confidence: s.confidence ?? null, region: s.region ?? "",
      };
    }),
    people: [
      { name: String(at(rp, "breeder").value), role: "breeder" as const, years: null, confidence: at(rp, "breeder").confidence ?? null, region: at(rp, "breeder").region ?? "" },
      { name: String(at(rp, "current_owner").value), role: "owner" as const, years: null, confidence: at(rp, "current_owner").confidence ?? null, region: at(rp, "current_owner").region ?? "" },
    ],
    earnings_by_year: [],
    earnings_total: null,
    placings: [],
  };

  const eq = ex.equistat_pdf;
  const doc = eq.document_type as Src;
  const rows = eq.results.map((r) => r.value as Record<string, unknown>);
  const report: FileRead = {
    document_kind: "earnings_report",
    document_title: String(doc.value),
    report_date: /run (\d{1,2}\/\d{1,2}\/\d{2,4})/.exec(String(doc.value))?.[1] ?? null,
    readable: true,
    retake_tip: null,
    horse: { ...blankHorse(), name: fact(eq.horse as Src) },
    ancestors: [["S", eq.sire], ["D", eq.dam], ["DS", eq.mgs]].map(([path, s]) => ({
      path: path as string, name: String((s as Src).value), reg_no: null, year: null, confidence: (s as Src).confidence ?? null, region: (s as Src).region ?? "",
    })),
    people: [
      ...eq.owners.map((o) => ({ name: String(o.value), role: "owner" as const, years: (o.years as string) ?? null, confidence: o.confidence ?? null, region: o.region ?? "" })),
      ...eq.riders.map((o) => ({ name: String(o.value), role: "rider" as const, years: /(\d{4}(?:-\d{4})?)/.exec(o.region ?? "")?.[1] ?? null, confidence: o.confidence ?? null, region: o.region ?? "" })),
    ],
    earnings_by_year: Object.entries(eq.earnings_by_year).map(([year, amount]) => ({ year, amount })),
    earnings_total: Number(eq.earnings_lifetime.value),
    placings: rows.map((v) => ({
      date: String(v.date), show: String(v.show), round: (v.round as string) || null, place: (v.place as number) ?? null, tie: Boolean(v.tie),
      money: v.money == null ? null : Number(v.money), code: (v.code as string) || null, restricts: (v.restricts as string) || null,
      owner: (v.owner as string) || null, rider: (v.exhibitor as string) || null, time: null,
    })),
  };
  const paperFile = nth(ex.files, 0), pdfFile = nth(ex.files, 1);
  return [
    { file: { name: paperFile.replace(/^[0-9a-f]{8}-/, ""), kind: "photo", size: 1_540_000, path: null }, read: paper },
    { file: { name: pdfFile.replace(/^[0-9a-f]{8}-/, ""), kind: "pdf", size: 412_000, pages: 4, path: null }, read: report },
  ];
}

const norm = (s: string) => s.toUpperCase().replace(/\s+\d{2}IBR\b/, "").replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();

// Registry hits, offspring, member records and results that the live lookups would return for this example.
export function exampleContext(ex: Example): MatchContext {
  const hits: Record<string, RegistryHit[]> = {};
  const created = new Set(ex.records.create.filter((c) => c.kind.startsWith("horse")).map((c) => norm(c.name)));
  const add = (h: RegistryHit, asked = h.name) => { const k = norm(asked); (hits[k] ??= []).push(h); };
  const all: Src[] = [...Object.values(ex.registration_paper), ex.equistat_pdf.horse as Src];
  const seen = new Set<string>();
  for (const s of all) {
    const m = s?.matched_record as Record<string, unknown> | undefined;
    if (!m || typeof m !== "object" || !String(m.table ?? "").includes("allbreed")) continue;
    const name = String(m.name ?? s.value);
    if (created.has(norm(String(s.value))) || seen.has(norm(name))) continue;
    seen.add(norm(name));
    const ids = (m.horse_ids as string[] | undefined) ?? [String(m.horse_id ?? `reg:${m.ancestor_reg ?? name}`)];
    for (const id of ids) {
      add({
        horse_id: id, name, foaled: yearFrom(s.foal_year_registry ?? s.foal_year), reg_no: (m.ancestor_reg as string) ?? (s.reg_no as string) ?? null,
        color: (s.color_registry as string) ?? null, sex: (s.sex_registry as string) ?? null, breed: "QUARTER HORSE",
      }, String(s.value));
    }
  }
  const bl = ex.registry_backload as Record<string, Record<string, unknown>[]>;
  const foals: Record<string, RegistryFoal[]> = {};
  const foalList = (rows: Record<string, unknown>[]) => rows.flatMap((r) =>
    ((r.horse_ids as string[]) ?? []).map((id) => ({ horse_id: id, name: String(r.name), foaled: yearFrom(r.dob) })));
  foals[norm("SAMPLE EMBER CREEK")] = foalList(at(bl, "sire_EL_SHADY_ZORRERO_offspring_in_registry"));
  foals[norm("MORNING MESA")] = foalList(at(bl, "dam_offspring_in_registry"));
  for (const r of [...at(bl, "sire_EL_SHADY_ZORRERO_offspring_in_registry"), ...at(bl, "dam_offspring_in_registry")])
    for (const id of (r.horse_ids as string[]) ?? []) add({ horse_id: id, name: String(r.name), foaled: yearFrom(r.dob), reg_no: null });

  const records: ExistingRecord[] = [
    { id: "person-clay-marlow", kind: "person", name: "Owen Marlow" },
    { id: "person-june-marlow", kind: "person", name: "June Marlow" },
  ];

  const results: ExistingResult[] = [];
  // Rodeo checks on the Equistat report that our WPRA results already have (no horse name on WPRA rows).
  for (const r of ex.equistat_pdf.results) {
    const m = r.matched_record as Record<string, string> | string;
    if (typeof m !== "object") continue;
    const v = r.value as Record<string, unknown>;
    const label = m.label ?? "";
    const date = /(\d{2})\/(\d{2})\/(\d{4})/.exec(label);
    results.push({
      id: m.source_id ?? "", horse_name: null, rider: "June Marlow", event: String(v.show).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) + (date ? ` ${date[3]}` : ""),
      place_name: label.split(/ \d{2}\//)[0] ?? null, date: date ? `${date[3]}-${date[1]}-${date[2]}` : null, place: Number(v.place), money: Number(v.money),
      source: "WPRA results", has_pedigree: false,
    });
  }
  const later = at(bl, "dam_MORNING_MESA_later_results").filter((r) => !r.duplicate_of);
  const lv = nth(later, 0);
  const [open, onu] = String(lv.placings).split(";").map((s) => s.trim());
  const lvRow = (id: string, cls: string): ExistingResult => {
    const place = Number(/(\d+)(?:st|nd|rd|th)/.exec(cls)?.[1]);
    return {
      id, horse_name: "MORNING MESA", rider: String(lv.rider), event: "Ridgeline Las Vegas Fall Classic", place_name: "Las Vegas, NV", date: "2023-10-31",
      class_name: cls.replace(/\s+\d+(st|nd|rd|th).*$/, ""), place, money: Number(/\$([\d,.]+)/.exec(cls)?.[1]?.replace(/,/g, "")), producer: String(lv.producer),
      source: "Registry data", has_pedigree: true,
    };
  };
  const lvIds = lv.ids as string[];
  results.push(lvRow(nth(lvIds, 0), open ?? ""), lvRow(nth(lvIds, 1), onu ?? ""));
  const dc = nth(later, 1);
  for (const id of dc.ids as string[])
    results.push({ id, horse_name: "MORNING MESA", rider: String(dc.rider), owner: String(dc.owner), event: "Meadow Classic 2024", place_name: "Abilene, TX", date: "2024-04-15",
      place: null, money: null, producer: null, source: "Registry data", has_pedigree: true });
  const nop = (nth(at(bl, "dam_offspring_in_registry"), 0).results as Record<string, unknown>);
  results.push({ id: String(nop.id), horse_name: "NOWORRIESNOHURRY", rider: String(nop.rider), event: "Ridgeline Mini Million Grand Prix", place_name: "Stephenville, TX",
    date: String(nop.event).match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? null, place: Number(nop.place), money: Number(nop.payout), source: "Registry data", has_pedigree: true });
  results.push({ id: "1142-5-r00008", horse_name: "HE CHASES THE WIND", rider: "Rosa Fenwick", event: "Run at the Rose Futurity 1st Go", place_name: null, date: "2025-06-06",
    place: 1, money: 1143, source: "Registry data", has_pedigree: true });
  const maybe = at(bl, "possible_matches_need_a_yes");
  results.push({ id: String(nth(maybe, 0).id), horse_name: "SAMPLE NOBLE GROVE", rider: "Toby Harlan", event: "The SUMMIT 2026", place_name: "Fort Worth, TX", date: "2026-07-15",
    class_name: "The SUMMIT 3D", place: 31, money: null, producer: "Sample Arena Promotions", source: "Registry data", has_pedigree: false });
  results.push({ id: String(nth(maybe, 1).id), horse_name: null, rider: "June Marlow", event: "ProRodeo Tour (Barrels) 1st Go", place_name: "Heber City, UT", date: "2019-08-02",
    place: 8, money: 714.23, source: "WPRA results", has_pedigree: false });
  const sire = at(ex.registration_paper, "sire");
  const ancestorYears = { [norm(String(sire.value))]: String(sire.foal_year_registry) };
  return { hits, foals, records, results, ancestorYears };
}
