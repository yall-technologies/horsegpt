import Link from "next/link";
import { StatusBadge } from "@/components/breeding/bits";
import { shortDate, ymdIn } from "@/lib/care-dates";
import { methodLabel } from "@/lib/data/breeding-types";
import { Badge } from "@core/ui/badge";
import { DAY_MS, HOUR_MS } from "../config/limits";
import type { Booking } from "../services/load-bookings";
import { DeskAnswerForm } from "./desk-answer-form";

const ANSWERS: Record<Booking["state"], string> = { waiting: "Waiting for your answer", accepted: "Accepted", declined: "Turned down", waitlisted: "On the waiting list", withdrawn: "Taken back" };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const places = (n: number) => (n === 0 ? "Season is full" : `${plural(n, "place")} left`);
function waited(askedAt: string, now: Date) {
  const ms = Math.max(0, now.getTime() - Date.parse(askedAt));
  if (ms >= DAY_MS) return `Waiting ${plural(Math.floor(ms / DAY_MS), "day")}`;
  const hours = Math.floor(ms / HOUR_MS);
  return hours ? `Waiting ${plural(hours, "hour")}` : "Asked within the hour";
}

/** One request with everything needed to answer it. */
export function DeskBooking({ b, now, tz, today, replyHours }: { b: Booking; now: Date; tz: string; today: string; replyHours: number }) {
  const mare = b.mare_name ?? "Mare";
  const canAnswer = (b.state === "waiting" || b.state === "waitlisted") && b.status === "booked";
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div className="min-w-0">
        <h3 className="long-text text-[19px]">
          {b.mare_animal_id ? <Link href={`/horses/a-${b.mare_animal_id}`} className="inline-flex min-h-12 items-center">{mare}</Link> : mare}
          {` to ${b.stallion_name}`}
        </h3>
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{ANSWERS[b.state]}</span>
          {b.late && <Badge tone="warn">Late</Badge>}
          {b.state === "accepted" && <StatusBadge status={b.status} />}
          {b.rebreed && <Badge>Rebreed</Badge>}
        </p>
        <p className="long-text text-[15px] text-muted">
          Asked by {b.asker ?? "a member"} on {shortDate(ymdIn(b.asked_at, tz), today)} · {methodLabel(b.method)} · {b.season_year} season
        </p>
        {b.state === "waiting" && <p className="text-[15px]">{waited(b.asked_at, now)}.{b.late ? ` The reply time is ${plural(replyHours, "hour")}.` : ""}</p>}
        {b.places_left != null && <p className="text-[15px] font-semibold">{places(b.places_left)}</p>}
        {b.note && <p className="long-text mt-1">Their note: {b.note}</p>}
        {b.answer && <p className="long-text mt-1 text-[15px] text-muted">Your note: {b.answer}</p>}
      </div>
      {canAnswer && <DeskAnswerForm booking={b.id} minor={b.asker_minor} waitlisted={b.state === "waitlisted"} />}
      <p className="flex flex-wrap gap-x-4">
        <Link href={`/breeding/${b.id}`} className="inline-flex min-h-12 items-center font-semibold">Open the booking</Link>
        {b.state === "accepted" && <Link href={`/breeding/${b.id}/contract`} className="inline-flex min-h-12 items-center font-semibold">Contract</Link>}
        {b.state === "accepted" && <Link href={`/breeding/${b.id}/papers`} className="inline-flex min-h-12 items-center font-semibold">Papers</Link>}
      </p>
    </li>
  );
}
