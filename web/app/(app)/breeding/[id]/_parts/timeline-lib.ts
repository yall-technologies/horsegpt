import { money, type Breeding, type BreedingRecord } from "@/lib/data/breeding";

export const KIND_WORDS: Record<string, string> = {
  heat_cycle: "Heat", breeding: "Bred", ultrasound: "Ultrasound", pregnancy_check: "Pregnancy check", foaling: "Foaling", foal_check: "Foal",
  foal_registration: "Registration", foal_watch_sign: "Foal watch", stallion_booking: "Stud fee", collection: "Collection", semen_shipment: "Semen arrived", semen_order: "Semen ordered",
};

export const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const shiftBack = (due: string) => { const d = new Date(`${due}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 340); return d.toISOString().slice(0, 10); };

export type Line = { key: string; on: string; kind: string; title: string; note: string | null };
export function buildTimeline(b: Breeding, recs: BreedingRecord[]): Line[] {
  const out: Line[] = [];
  const logged = new Set(recs.filter((r) => r.kind === "breeding").map((r) => r.occurred_on));
  for (const d of b.bred_dates) if (!logged.has(d)) out.push({ key: `bred-${d}`, on: d, kind: "Bred", title: `Bred to ${b.stallion_name ?? "stallion"}`, note: null });
  for (const r of recs) {
    const d = r.details;
    const note = [
      d.vet ? `Vet: ${String(d.vet)}` : null,
      n(d.motility_pct) != null ? `${d.motility_pct}% motile` : null,
      n(d.arrival_temp_f) != null ? `${d.arrival_temp_f} °F on arrival` : null,
      n(d.doses) != null ? `${d.doses} dose${d.doses === 1 ? "" : "s"}` : null,
      d.carrier ? String(d.carrier) : null,
      n(d.payment_cents) != null ? money(Number(d.payment_cents)) : null,
      n(d.igg_mg_dl) != null ? `IgG ${d.igg_mg_dl} mg/dL` : null,
      n(d.weight_lb) != null ? `${d.weight_lb} lb` : null,
      n(d.height_hands) != null ? `${d.height_hands} hands` : null,
      n(d.follicle_mm) != null ? `${d.follicle_mm} mm follicle` : null,
      d.findings ? String(d.findings) : null,
    ].filter(Boolean).join(" · ") || null;
    out.push({ key: r.id, on: r.occurred_on, kind: KIND_WORDS[r.kind] ?? "Record", title: r.title ?? KIND_WORDS[r.kind] ?? r.kind, note });
  }
  if (b.foaled_on && !recs.some((r) => r.kind === "foaling")) out.push({ key: "foaled", on: b.foaled_on, kind: "Foaling", title: b.status === "lost" ? "Foal lost" : "Foaled", note: null });
  return out.sort((a, c) => c.on.localeCompare(a.on));
}
