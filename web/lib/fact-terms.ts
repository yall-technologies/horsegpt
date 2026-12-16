// Horse wiki helpers that need no database or model, so they are unit tested (tests/unit/fact-terms.test.mjs).

export const SUBJECT_KINDS = ["horse", "event", "result", "person", "organization", "rule", "other"] as const;
export const FACT_CLASSES = ["final_result", "standings", "news", "pedigree", "rulebook", "reference", "upcoming_event", "other"] as const;
export type SubjectKind = (typeof SUBJECT_KINDS)[number];
export type FactClass = (typeof FACT_CLASSES)[number];

export type RawFact = {
  subject_kind: string; subject: string; field: string; value: string;
  unit?: string | null; as_of?: string | null; url: string; quote?: string | null; kind?: string | null;
};
export type CleanFact = {
  subject_kind: SubjectKind; subject: string; field: string; value: string;
  unit: string | null; as_of: string | null; url: string; quote: string | null; kind: FactClass;
};

const STOP = new Set(("the a an and or of in on at to for from by with who what when where which how is are was were " +
  "did does do won win wins winner winners latest current this that these those about tell me show give list " +
  "horse horses rider riders please our your their his her its it has had have done lately recently much many").split(" "));

// Words worth matching a saved fact on: names, events, years. Lower case, no stop words, no duplicates.
export function searchTerms(text: string): string[] {
  const words = text.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).map((w) => w.replace(/'s$|'/g, ""));
  return [...new Set(words.filter((w) => w.length >= 3 && !STOP.has(w) || /^(19|20)\d{2}$/.test(w)))].slice(0, 12);
}

// How well a saved fact matches the words: share of words found in its subject, field and value.
export function scoreFact(terms: string[], f: { subject_ref: string; field: string; value: string }): number {
  if (!terms.length) return 0;
  const hay = `${f.subject_ref} ${f.field.replace(/_/g, " ")} ${f.value}`.toLowerCase();
  return terms.filter((t) => hay.includes(t)).length / terms.length;
}

const OFFICIAL = /(^|\.)(prca(rodeo)?\.com|wpra\.com|nbha\.com|aqha\.com|apha\.com|nrha\.com|ncha\.com|nrcha\.com|nfrexperience\.com|prorodeo\.com|bettertogetherrodeo\.com|ahc\.org|aaep\.org|usef\.org|equibase\.com|jockeyclub\.com|kentuckyderby\.com|usda\.gov|equinediseasecc\.org)$/;

// 3 = the association or official body itself, 2 = any other page.
export function trustFor(url: string): 2 | 3 {
  const m = /^https?:\/\/([^/?#:]+)/i.exec(url);
  const host = (m?.[1] ?? "").toLowerCase().replace(/^www\./, "");
  return OFFICIAL.test(host) ? 3 : 2;
}

// Keeps only well formed facts whose page was really read in this search.
export function cleanFacts(raw: RawFact[], readUrls: string[], max = 40): CleanFact[] {
  const urls = new Set(readUrls);
  const out: CleanFact[] = [];
  const seen = new Set<string>();
  for (const r of raw ?? []) {
    if (!r || !urls.has(r.url)) continue;
    const subject = String(r.subject ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
    const value = String(r.value ?? "").replace(/\s+/g, " ").trim().slice(0, 1000);
    const field = String(r.field ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
    if (!subject || !value || !field) continue;
    const kind = (SUBJECT_KINDS as readonly string[]).includes(r.subject_kind) ? (r.subject_kind as SubjectKind) : "other";
    const cls = (FACT_CLASSES as readonly string[]).includes(String(r.kind)) ? (r.kind as FactClass) : "other";
    const asOf = r.as_of && /^\d{4}-\d{2}-\d{2}$/.test(r.as_of) && !Number.isNaN(Date.parse(r.as_of)) ? r.as_of : null;
    const key = `${kind}|${subject.toLowerCase()}|${field}|${value.toLowerCase()}|${r.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ subject_kind: kind, subject, field, value, unit: r.unit ? String(r.unit).slice(0, 30) : null, as_of: asOf,
      url: r.url, quote: r.quote ? String(r.quote).slice(0, 500) : null, kind: cls });
    if (out.length >= max) break;
  }
  return out;
}

// The first JSON object in a model reply (it may sit inside ```json fences or after a sentence). null = none.
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const t = String(text ?? "");
  for (let start = t.indexOf("{"); start !== -1; start = t.indexOf("{", start + 1)) {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < t.length; i++) {
      const c = t[i];
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try { const v = JSON.parse(t.slice(start, i + 1)); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch { /* try the next one */ }
        break;
      }
    }
  }
  return null;
}
