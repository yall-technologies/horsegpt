import { day, eventHref, historyHref, param, timeOrScore, usd } from "@/components/results/format";
import { allResultsFor } from "@/lib/data/event-pages";
import { eventPlacings, getEvent, isKind, isSrc, placeLabel } from "@/lib/data/results-read";
import { PublicPage } from "@features/app-shell";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { Logo } from "@core/ui/logo";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { resultNumbers } from "../data/numbers";
import { ratesOf } from "../domain/form";
import type { RecordLine } from "../domain/lines";

type Row = RecordLine & { title: string | null; sub: string; href: string | null };
type Shown = { title: string; sub: string; rows: Row[] };

async function read(what: string, src: string, ref: string): Promise<Shown | "error" | null> {
  if (!isSrc(src)) return null;
  if (isKind(what)) {
    const got = await allResultsFor(what, src, ref);
    if (!got.ok) return "error";
    const name = what === "horse" ? got.data.find((l) => l.horse)?.horse : got.data.find((l) => l.rider)?.rider;
    if (!name) return null;
    return { title: name, sub: what === "horse" ? "Horse" : "Rider", rows: got.data.map((l) => ({ ...l, title: l.event_name, href: l.event_src && l.event_ref ? eventHref(l.event_src, l.event_ref) : null,
      sub: [day(l.event_date), l.class_name, what === "horse" ? l.rider : l.horse].filter(Boolean).join(" · ") })) };
  }
  const [head, lines] = await Promise.all([getEvent(src, ref), eventPlacings(src, ref)]);
  if (!head.ok || !lines.ok) return "error";
  if (!head.data) return null;
  const e = head.data;
  return { title: e.name ?? "Event", sub: [day(e.start_date), e.venue, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · "),
    rows: lines.data.map((l) => ({ ...l, event_name: e.name, event_src: src, event_ref: ref, event_date: e.start_date, city: e.city, state: e.state, discipline: e.discipline, source_label: null, title: l.rider ?? l.horse, href: l.rider_ref ? historyHref("rider", src, l.rider_ref) : null, sub: [l.rider ? l.horse : null, l.class_name].filter(Boolean).join(" · ") })) };
}

/** A show's, horse's or rider's published results for somebody without an account: the facts, and a way in. Nothing a member added is on it. */
export async function OpenResultsPage({ params }: { params: Promise<{ what: string; src: string; ref: string }> }) {
  const p = await params;
  const ref = param(p.ref);
  if (!(await readLiveFlag("results_public_pages"))) redirect("/sign-in");
  const [got, n] = await Promise.all([read(p.what, p.src, ref), resultNumbers(["results_rows_shown"])]);
  if (!got) notFound();
  if (got === "error" || !n) return <PublicPage className="mx-auto max-w-[800px] p-4"><ErrorState title="These results didn't load" body="Try again in a minute." /></PublicPage>;
  const rates = ratesOf(got.rows);
  const rows = got.rows.slice(0, n.results_rows_shown);
  const back = `/results/${p.what}/${p.src}/${encodeURIComponent(ref)}`;
  return (
    <PublicPage className="mx-auto grid max-w-[800px] gap-5 p-4 md:py-8">
      <Logo />
      <div><h1 className="long-text">{got.title}</h1><p className="text-muted long-text">{got.sub}</p></div>
      <dl className="grid grid-cols-3 gap-3">
        {[["Runs", rates.runs], ["Wins", rates.won], ["Money counted", usd(rates.money)]].map(([k, v]) => <div key={k} className="rounded-[12px] border border-line bg-card p-3"><dt className="text-[14px] text-muted">{k}</dt><dd className="text-[19px] font-bold num">{v}</dd></div>)}
      </dl>
      <ol className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="open-rows">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-[64px_1fr_auto] items-start gap-3 px-4 py-3">
            <strong className="text-[19px] num">{placeLabel(r.place)}</strong>
            <span className="min-w-0"><span className="block font-semibold long-text">{r.href ? <Link href={r.href} className="inline-flex min-h-11 items-center underline">{r.title ?? "Not named"}</Link> : (r.title ?? "Not named")}</span><span className="block text-[14.5px] text-muted long-text">{r.sub}</span></span>
            <span className="text-right num">{timeOrScore(r.time_sec, r.score)}{r.money ? <span className="block font-semibold">{usd(r.money)}</span> : null}</span>
          </li>
        ))}
      </ol>
      {rows.length < got.rows.length && <p className="text-muted"><span>Results listed here:</span> <span className="num">{rows.length} / {got.rows.length}</span>. <span>Members see all of them.</span></p>}
      <div className="flex flex-wrap gap-3 rounded-[16px] border border-line bg-card p-4">
        <p className="w-full">Members can filter these, compare them and follow them. HorseGPT is by invite.</p>
        <ButtonLink href={`/sign-in?next=${encodeURIComponent(back)}`} variant="primary">Sign in</ButtonLink>
        <ButtonLink href="/help">How to join</ButtonLink>
      </div>
    </PublicPage>
  );
}
