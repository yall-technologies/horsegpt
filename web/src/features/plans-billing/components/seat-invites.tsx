import { Card } from "@core/ui";
import { TakeSeat } from "./seat-forms";
import type { SeatInvite } from "../domain/team-seats";

export function SeatInvites({ invites }: { invites: SeatInvite[] }) {
  if (invites.length === 0) return null;
  return (
    <section aria-labelledby="offers-h" className="grid gap-3">
      <h2 id="offers-h" className="text-[19px]">A seat is waiting for you</h2>
      {invites.map((i) => (
        <Card key={i.seat_id} className="grid gap-3">
          <p><span className="font-semibold">{i.owner_name}</span> <span>gave you a seat on their Business plan. They pay; you get its AI limits. Your horses, records and chats stay private to you.</span></p>
          <TakeSeat seat={i.seat_id} />
        </Card>
      ))}
    </section>
  );
}
