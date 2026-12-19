import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ActionForm } from "@/components/community/action-form";
import { removeNominationAction } from "@/app/(app)/programs/actions";
import { day } from "./format";

// Row shapes as Breeding's programs read them (structural, so this widget never imports Breeding's files).
type Nomination = { id: string; horse: string; program: string; year: number | null; enrollment_no: string | null; paid_status: string };
type Upcoming = { horse: string; program: string; label: string; due: string; amount: string | null; slug: string | null };

const PAID: Record<string, string> = { unpaid: "Not paid yet", partial: "Partly paid", paid: "Paid", not_needed: "No fee" };

// The member's own nominations, each with a remove button.
export function NominationList({ rows, slugOf }: { rows: Nomination[]; slugOf?: Map<string, string> }) {
  return (
    <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" aria-label="Your nominations">
      {rows.map((n) => {
        const slug = slugOf?.get(n.program.toLowerCase());
        return (
          <li key={n.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold long-text">{n.horse}</p>
              <p className="text-[14.5px]">{slug ? <Link href={`/programs/${encodeURIComponent(slug)}`} className="underline">{n.program}</Link> : n.program}{n.year ? ` · ${n.year}` : ""}{n.enrollment_no ? ` · No. ${n.enrollment_no}` : ""}</p>
              <p className="mt-1"><Badge tone={n.paid_status === "paid" || n.paid_status === "not_needed" ? "ok" : "warn"}>{PAID[n.paid_status] ?? n.paid_status}</Badge></p>
            </div>
            <ActionForm action={removeNominationAction} hidden={{ id: n.id }} variant="ghost" buttonClassName="min-h-12" submit={<>Remove<span className="sr-only"> {n.horse} from {n.program}</span></>} />
          </li>
        );
      })}
    </ul>
  );
}

export function DeadlineList({ rows }: { rows: Upcoming[] }) {
  return (
    <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" aria-label="Upcoming deadlines">
      {rows.map((d, i) => (
        <li key={i} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 md:px-5">
          <p className="w-32 shrink-0 font-bold num">{day(d.due)}</p>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{d.label}</p>
            <p className="text-[14.5px] text-muted">{d.horse} · {d.slug ? <Link href={`/programs/${encodeURIComponent(d.slug)}`} className="underline">{d.program}</Link> : d.program}</p>
          </div>
          {d.amount && <p className="font-semibold num">{d.amount}</p>}
        </li>
      ))}
    </ul>
  );
}
