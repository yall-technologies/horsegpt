import "server-only";
import { getT } from "@core/i18n/server";
import type { TeamInvite } from "../domain/team-seats";
import { AcceptSeatButton } from "./accept-seat-button";

// Business seats someone is holding for me.
export async function TeamInvites({ invites }: { invites: TeamInvite[] }) {
  if (invites.length === 0) return null;
  const t = await getT();
  return (
    <ul className="grid gap-3">
      {invites.map((i) => (
        <li key={i.seat_id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <p className="font-semibold">{t("seats.invite").replace("{name}", i.owner_name).replace("{plan}", i.plan_name)}</p>
          <p className="text-[15px] text-muted">{t("seats.inviteSub")}</p>
          <AcceptSeatButton seatId={i.seat_id} />
        </li>
      ))}
    </ul>
  );
}
