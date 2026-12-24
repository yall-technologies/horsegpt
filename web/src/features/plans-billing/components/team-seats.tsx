import "server-only";
import { getT } from "@core/i18n/server";
import type { TeamSeat } from "../domain/team-seats";
import { AddSeatForm } from "./add-seat-form";
import { SeatRow } from "./seat-row";

// The people on a Business plan, for the person who pays and the managers they picked. Anyone else sees nothing here.
export async function TeamSeats({ seats, planId, isOwner }: { seats: TeamSeat[]; planId: string | null; isOwner: boolean }) {
  const [first] = seats;
  if (!first || !planId) return null;
  const t = await getT();
  const { seats_used: used, seats_total: total } = first;
  return (
    <section aria-labelledby="team-h" id="team" className="grid gap-4">
      <div className="grid gap-1">
        <h2 id="team-h" className="text-[22px]">{t("seats.title")}</h2>
        <p className="text-muted">{t("seats.count").replace("{used}", String(used)).replace("{total}", String(total))}</p>
      </div>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {seats.map((s) => <SeatRow key={s.seat_id} seat={s} isOwner={isOwner} />)}
      </ul>
      {used < total ? <AddSeatForm planId={planId} /> : <p className="notice">{t(isOwner ? "seats.fullOwner" : "seats.err.full")}</p>}
    </section>
  );
}
