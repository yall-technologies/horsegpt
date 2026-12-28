import { semenQuality } from "@/lib/breeding/dates";
import { shortDate } from "@/lib/care-dates";
import type { BreedingRecord } from "@/lib/data/breeding-types";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** One collection or shipment, with what the numbers mean for a fresh collection. */
export function DeskRecordRow({ r, today }: { r: BreedingRecord; today: string }) {
  const motility = num(r.details.motility_pct), conc = num(r.details.concentration_m_per_ml), volume = num(r.details.volume_ml), doses = num(r.details.doses);
  const q = r.kind === "collection" && motility != null ? semenQuality({ kind: "fresh", motilityPct: motility, concentrationMPerMl: conc, volumeMl: volume }) : null;
  const perDose = doses && motility != null && conc != null && volume != null ? Math.round((motility * conc * volume) / 100 / doses) : null;
  return (
    <li className="grid gap-0.5 px-4 py-3 md:px-5">
      <p className="long-text font-semibold">{r.title ?? (r.kind === "collection" ? "Collection" : "Shipment")} · <span className="num">{shortDate(r.occurred_on, today)}</span></p>
      <p className="num text-[15px] text-muted">{[
        motility != null ? `${motility}% motile` : null, conc != null ? `${conc} million/mL` : null, volume != null ? `${volume} mL` : null,
        doses != null ? `${doses} doses` : null, r.details.carrier ? String(r.details.carrier) : null,
      ].filter(Boolean).join(" · ")}</p>
      {q && q.points.length > 1 && <p className="text-[15px]">{q.points.slice(1).join(" ")}{perDose != null ? ` Split ${doses} ways: about ${perDose.toLocaleString("en-US")} million a dose.` : ""}</p>}
    </li>
  );
}
