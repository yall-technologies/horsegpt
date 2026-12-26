import Link from "next/link";
import type { ReactNode } from "react";
import { shortDate, timeIn, ymdIn } from "@/lib/care-dates";
import type { ItemDetail, PastDate } from "../../data/item-types";
import { alertWords } from "../../domain/alert-choices";
import { planWords } from "../../domain/repeat-plan";
import { itemHref } from "../../domain/item-href";

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-0.5 border-b border-line px-4 py-3 last:border-b-0 sm:grid-cols-[150px_1fr] sm:gap-4"><dt className="text-[15px] text-muted">{label}</dt><dd className="min-w-0 font-semibold long-text">{children}</dd></div>
);

function sees(i: ItemDetail) {
  if (i.visibility === "private") return "Just you";
  if (i.horses.length) return "People who can see the horse's dates";
  return i.barn ? `The team at ${i.barn}` : "Just you";
}

function alertLine(i: ItemDetail) {
  if (!i.alerts.length) return "None for you";
  const by = [i.alerts.some((a) => a.channel === "app") && "in the app", i.alerts.some((a) => a.channel === "email") && "by email"].filter(Boolean).join(" and ");
  const when = [...new Set(i.alerts.map((a) => a.minutes))].map((m) => alertWords(m, i.allDay)).join(", ");
  return `${when}, ${by}${i.alerts.some((a) => a.until_done) ? ". Keeps reminding you until it's done" : ""}`;
}

export function ItemFacts({ i, today, tz, locale }: { i: ItemDetail; today: string; tz: string; locale?: string }) {
  const repeats = planWords(i.repeat, today);
  return (
    <dl className="overflow-hidden rounded-[16px] border border-line bg-card">
      {i.horses.length > 0 && <Fact label={i.horses.length === 1 ? "Horse" : "Horses"}><span className="flex flex-wrap gap-x-3">{i.horses.map((h) => <Link key={h.id} href={`/care/${h.id}`}>{h.name}</Link>)}</span></Fact>}
      {repeats && <Fact label="Repeats">{repeats}{i.next.length > 0 && <span className="block font-normal text-muted">Next: {i.next.map((d, n) => <span key={d}>{n > 0 && ", "}<Link href={itemHref(i.id, d)}>{shortDate(ymdIn(d, tz), today, locale)}</Link></span>)}</span>}</Fact>}
      {i.people.length > 0 && <Fact label="Who does it">{i.people.map((p) => p.name).join(", ")}</Fact>}
      <Fact label="Your alerts">{alertLine(i)}</Fact>
      <Fact label="Who sees it">{sees(i)}</Fact>
      {i.notes && <Fact label="Notes"><span className="whitespace-pre-wrap font-normal">{i.notes}</span></Fact>}
      {!i.mine && i.addedBy && <Fact label="Added by">{i.addedBy}</Fact>}
    </dl>
  );
}

/** Who did the last ones and when. Says so plainly when there is no history yet. */
export function ItemHistory({ rows, today, tz, locale }: { rows: PastDate[]; today: string; tz: string; locale?: string }) {
  if (!rows.length) return <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Nothing yet. Each time it&apos;s marked done, it shows here with who did it.</p>;
  return (
    <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
      {rows.map((h) => (
        <li key={`${h.at}-${h.done_at}`} className="grid gap-0.5 border-b border-line px-4 py-3 last:border-b-0">
          <p className="font-semibold">{shortDate(ymdIn(h.at, tz), today, locale)}: <span>{h.status === "done" ? "done" : "skipped"}</span></p>
          <p className="text-[15px] text-muted long-text">{h.by && <><span>By</span> {h.by} · </>}{[h.done_at && `${shortDate(ymdIn(h.done_at, tz), today, locale)}, ${timeIn(h.done_at, tz)}`, h.note].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ul>
  );
}
