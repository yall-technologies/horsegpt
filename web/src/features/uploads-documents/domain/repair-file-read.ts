import { z } from "zod";
import { Ancestor, FileReadSchema, Person, Placing, v } from "./extract-core-shared";
import { money } from "./money";

// Reading models often send a near miss: a missing list, a confidence of 95 instead of 0.95, a kind not on the list, one bad
// placing row. This fixes the shape only (never the words read): fills what is missing as "not read", keeps the rows that
// fit and drops the ones that don't, so one stray field doesn't throw away a whole photo.
export function repairFileRead(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const o = raw as Record<string, unknown>;
  if (!("horse" in o) && !("document_title" in o) && !("placings" in o)) return raw; // nothing read at all: not a near miss
  const str = (v: unknown) => (typeof v === "string" ? v : v == null ? null : String(v));
  const conf = (v: unknown) => { const n = typeof v === "string" ? Number(v) : v; if (typeof n !== "number" || !Number.isFinite(n)) return null; const x = n > 1 && n <= 100 ? n / 100 : n; return x >= 0 && x <= 1 ? x : null; };
  const fact = (v: unknown) => {
    if (typeof v === "string" || typeof v === "number") return { value: String(v), confidence: null, region: "", quote: String(v) };
    const f = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return { value: str(f.value), confidence: conf(f.confidence), region: str(f.region) ?? "", quote: str(f.quote) ?? "" };
  };
  const list = <T extends z.ZodType>(v: unknown, schema: T, fix: (x: Record<string, unknown>) => unknown) =>
    (Array.isArray(v) ? v : []).flatMap((x) => { const r = schema.safeParse(x && typeof x === "object" ? fix(x as Record<string, unknown>) : x); return r.success ? [r.data] : []; });
  const kinds = FileReadSchema.shape.document_kind.options as readonly string[];
  const h = (o.horse && typeof o.horse === "object" ? o.horse : {}) as Record<string, unknown>;
  const num = (v: unknown) => { const n = typeof v === "string" ? Number(v.replace(/[$,]/g, "")) : v; return typeof n === "number" && Number.isFinite(n) ? n : null; };
  return {
    document_kind: kinds.includes(String(o.document_kind)) ? o.document_kind : "other",
    document_title: str(o.document_title) ?? "",
    report_date: str(o.report_date),
    readable: typeof o.readable === "boolean" ? o.readable : true,
    retake_tip: str(o.retake_tip),
    horse: Object.fromEntries(["name", "reg_no", "breed", "color", "sex", "foal_date", "foaled_in", "conception"].map((k) => [k, fact(h[k])])),
    ancestors: list(o.ancestors, Ancestor, (a) => ({ ...a, confidence: conf(a.confidence), region: str(a.region) ?? "", reg_no: str(a.reg_no), year: str(a.year) })),
    people: list(o.people, Person, (p) => ({ ...p, role: typeof p.role === "string" ? p.role.toLowerCase() : p.role, confidence: conf(p.confidence), region: str(p.region) ?? "", years: str(p.years) })),
    earnings_by_year: list(o.earnings_by_year, z.object({ year: z.string(), amount: z.number() }), (e) => ({ year: str(e.year), amount: num(e.amount) })),
    earnings_total: num(o.earnings_total),
    placings: list(o.placings, Placing, (p) => ({
      ...p, date: str(p.date), show: str(p.show), round: str(p.round), place: num(p.place), tie: p.tie === true, money: num(p.money),
      code: str(p.code), restricts: str(p.restricts), owner: str(p.owner), rider: str(p.rider), time: str(p.time),
    })),
  };
}
