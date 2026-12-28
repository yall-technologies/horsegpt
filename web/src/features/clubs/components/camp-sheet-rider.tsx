import type { CampRider } from "../data/camps";
import type { Health, Pickup } from "../data/care";
import { HealthView } from "./health-view";

export function CampSheetRider({ r, health, pickups }: { r: CampRider; health?: Health; pickups: Pickup[] }) {
  return (
    <section className="grid gap-2 border-t-2 border-ink pt-3 print:break-inside-avoid">
      <h2 className="long-text">{r.name}</h2>
      {(r.horse || r.note) && <p className="long-text">{[r.horse && `Horse: ${r.horse}`, r.note].filter(Boolean).join(". ")}</p>}
      {health ? <HealthView health={health} /> : <p>No health form on file.</p>}
      <p className="long-text"><strong>May pick up:</strong> {pickups.length ? pickups.map((p) => [p.name, p.relation, p.phone].filter(Boolean).join(", ")).join("; ") : "Nobody listed."}</p>
    </section>
  );
}
