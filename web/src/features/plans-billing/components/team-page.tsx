import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { getMyPlanRow } from "../services/get-my-plan-row";
import { getSeatInvites } from "../services/get-seat-invites";
import { getSeats } from "../services/get-seats";
import { SEAT_ROLE, type Seat } from "../domain/team-seats";
import { AddSeat, SeatButtons } from "./seat-forms";
import { SeatInvites } from "./seat-invites";

export const teamMetadata: Metadata = { title: "Team seats" };

/** The Business plan this member may hand out seats on: their own, or one they were made a manager of. */
async function teamPlan(): Promise<string | null> {
  const mine = await getMyPlanRow();
  if (mine?.plan_slug !== "business" || !mine.subscription_id) return null;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("can_manage_team", { p_sub: mine.subscription_id });
  return data === true ? mine.subscription_id : null;
}

export async function TeamPage() {
  const [sub, invites, me] = await Promise.all([teamPlan(), getSeatInvites(), getMe()]);
  const seats = sub ? await getSeats(sub) : null;
  const [first] = seats?.rows ?? [];
  const iPay = seats?.rows.some((s) => s.role === "owner" && s.user_id === me?.userId) ?? false;
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <p><Link href="/plans" className="inline-flex min-h-12 items-center">Back to plans</Link></p>
      <PageHeader title="Team seats" sub="Give the people you work with a seat on your Business plan. One bill, and each person keeps their own private account." />
      <SeatInvites invites={invites.rows} />
      {!sub && invites.rows.length === 0 && (
        <EmptyState icon="profiles" title="No team yet" body="Seats come with the Business plan. You pay for each seat, and everyone in it gets the plan's AI limits." action={{ label: "See the Business plan", href: "/plans" }} />
      )}
      {seats?.state === "error" && <ErrorState title="Your seats didn't load" body="Reload the page to try again." />}
      {sub && first && (
        <>
          <Card className="grid gap-3"><h2 className="text-[19px]">Add a person</h2>
            <p><span className="font-semibold tabular-nums">{first.seats_used}</span> <span>of</span> <span className="font-semibold tabular-nums">{first.seats_total}</span> <span>seats taken</span></p>
            <AddSeat sub={sub} full={first.seats_used >= first.seats_total} /></Card>
          <section aria-labelledby="people-h"><h2 id="people-h" className="mb-2.5 text-[19px]">People with a seat</h2>
            <ul className="grid gap-3">{seats?.rows.map((s) => <li key={s.seat_id}><SeatRow seat={s} iPay={iPay} /></li>)}</ul></section>
        </>
      )}
    </div>
  );
}

function SeatRow({ seat, iPay }: { seat: Seat; iPay: boolean }) {
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="long-text font-semibold">{seat.display_name ?? seat.email ?? "Member"}</span>
        <Badge>{SEAT_ROLE[seat.role]}</Badge>
        {!seat.accepted_at && <Badge tone="warn">Not taken yet</Badge>}
      </div>
      {seat.display_name && seat.email && <p className="long-text text-[15px] text-muted">{seat.email}</p>}
      {seat.role !== "owner" && <SeatButtons seat={seat.seat_id} role={seat.role} canSetRole={iPay} />}
    </Card>
  );
}
