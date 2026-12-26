import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { QrCode } from "@/components/events/qr";
import { safeTz } from "@/lib/care-dates";
import { getEventPage, myHorses, papersFor } from "@/lib/data/events";
import { checkinCode, checkinPayload, checkPapers, clock, dateRange, ENTRY_STATUS, horseLabel, money, PAPER_LABEL, STEP_LABEL, when } from "@/lib/events-core";
import { myDraws } from "../domain/riders-ahead";
import { isOut } from "../domain/season";
import { PacketTools } from "./packet-tools";
import { Section } from "./section";
import { UpNext } from "./up-next";

export const showPacketMetadata: Metadata = { title: "Show-day packet" };

/** One page to live on at the grounds: check-in codes, draw, stalls, papers, plan and schedule. Opens without signal once it has been opened with it. */
export async function ShowPacketPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { page, failed } = await getEventPage(slug);
  if (failed) return <ErrorState title="Your packet can't be read right now" body="Try again in a minute. The office can also find you by name." />;
  if (!page) notFound();
  const e = page.event, tz = safeTz(e.timezone ?? (await getTz()));
  const entries = page.entries.filter((x) => !isOut(x));
  const ids = [...new Set(entries.flatMap((x) => x.animal_id ?? []))];
  const [horses, papers, n] = await Promise.all([myHorses(), papersFor(ids), liveNumbers(["event_run_seconds", "event_up_next_riders"])]);
  const name = new Map(page.classes.map((c) => [c.id, c.name]));
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <div>
        <Link href={`/events/${slug}`} className="font-semibold text-teal-dark underline underline-offset-4 print:hidden">Back to the event</Link>
        <h1>Show-day packet</h1>
        <p className="text-[17px] font-semibold long-text">{e.name}</p>
        <p className="text-muted">{dateRange(e.starts_on, e.ends_on)} · {[e.venue, e.city, e.state].filter(Boolean).join(", ") || "Place not posted"}{e.contact ? ` · Office: ${e.contact}` : ""}</p>
      </div>
      <PacketTools at={new Date().toISOString()} tz={tz} />
      {!entries.length ? <EmptyState icon="qr" title="No entries at this show" body="Enter a class and your packet fills itself in." action={{ label: "Enter this event", href: `/events/${slug}#enter` }} /> : (
        <>
          <UpNext draws={myDraws(page, n.event_run_seconds, new Date())} tz={tz} soon={n.event_up_next_riders} />
          <Section id="codes" title="Check-in codes" sub="The office scans one or types the letters under it.">
            <ul className="grid gap-3 sm:grid-cols-2">
              {entries.map((x) => (
                <li key={x.id} className="grid break-inside-avoid justify-items-center gap-2 rounded-[16px] border-2 border-ink bg-card p-4 text-center">
                  <p className="font-semibold long-text">{name.get(x.class_id) ?? "Class"}</p><p>{x.horse_name ?? "Your horse"}{x.rider_name ? ` · ${x.rider_name}` : ""}</p>
                  <QrCode text={checkinPayload(x.id)} label={`Check-in code for ${name.get(x.class_id) ?? "your class"}, ${x.horse_name ?? "your horse"}`} />
                  <p className="font-mono text-[28px] font-bold tracking-[0.12em] num">{checkinCode(x.id)}</p>
                  <p className="flex flex-wrap justify-center gap-1.5"><Badge>{ENTRY_STATUS[x.status] ?? x.status}</Badge>{x.back_number && <Badge>Back #{x.back_number}</Badge>}{x.draw_position && <Badge>Draw #{x.draw_position}</Badge>}</p>
                </li>
              ))}
            </ul>
          </Section>
          {page.stalls.some((s) => s.status !== "cancelled") && (
            <Section id="stalls" title="Stalls and RV"><ul className="grid gap-1">{page.stalls.filter((s) => s.status !== "cancelled").map((s) => <li key={s.id} className="rounded-[12px] bg-side px-3 py-2">{s.kind === "rv" ? "RV spot" : "Stall"}{s.qty > 1 ? ` × ${s.qty}` : ""}: <strong>{s.stall_label ?? "number not given yet"}</strong> · {dateRange(s.arrive_on, s.depart_on)}</li>)}</ul></Section>
          )}
          {ids.length > 0 && (
            <Section id="papers" title="Health papers">
              <ul className="grid gap-1">{horses.rows.filter((h) => ids.includes(h.id)).flatMap((h) => checkPapers(papers.rows.filter((p) => p.animalId === h.id), e.starts_on, e.ends_on).map((c) => (
                <li key={h.id + c.kind} className="flex items-start gap-2 rounded-[12px] bg-side px-3 py-2"><Icon name={c.state === "valid" ? "check" : "alert"} className={c.state === "valid" ? "mt-0.5 text-ok" : "mt-0.5 text-gold-ink"} /><span><strong>{horseLabel(h)}, {PAPER_LABEL[c.kind]}: </strong>{c.state === "missing" ? "none on file" : `good through ${dateRange(c.goodThrough, null)}`}</span></li>
              )))}</ul>
              <Link href="/uploads" className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4 print:hidden">Open the papers themselves</Link>
            </Section>
          )}
          {page.plans[0] && <Section id="plan" title="Your plan"><ol className="grid gap-1">{page.plans[0].steps.map((s) => <li key={s.step} className="flex gap-3"><span className="w-24 shrink-0 font-semibold num">{clock(s.at, tz)}</span>{STEP_LABEL[s.step] ?? s.step}</li>)}</ol></Section>}
          {page.total && <p className="num">Total for this show: <strong>{money(page.total.total_cents)}</strong></p>}
        </>
      )}
      {page.schedule.length > 0 && <Section id="schedule" title="Schedule"><ol className="grid gap-1">{page.schedule.map((s) => <li key={s.id} className="flex flex-wrap gap-x-3 rounded-[12px] bg-side px-3 py-2"><span className="font-semibold num">{when(s.starts_at, tz)}</span>{s.label}{s.arena ? ` · ${s.arena}` : ""}</li>)}</ol></Section>}
    </div>
  );
}
