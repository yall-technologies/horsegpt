import { param, timeOrScore, usd } from "@/components/results/format";
import { placeLabel } from "@/lib/data/results-read";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { Logo } from "@core/ui/logo";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { resultNumbers } from "../data/numbers";
import { openRecord } from "../data/open-record";
import { ratesOf } from "../domain/form";

/** A show's, horse's or rider's published results for somebody without an account: the facts, and a way in. Nothing a member added is on it. */
export async function OpenResultsPage({ params }: { params: Promise<{ what: string; src: string; ref: string }> }) {
  const p = await params;
  const ref = param(p.ref);
  const back = `/results/${encodeURIComponent(p.what)}/${encodeURIComponent(p.src)}/${encodeURIComponent(ref)}`;
  if (await getMe()) redirect(back); // a member gets the whole page, not the short one for people without an account
  if (!(await readLiveFlag("results_public_pages"))) redirect(`/sign-in?next=${encodeURIComponent(back)}`);
  const [got, n] = await Promise.all([openRecord(p.what, p.src, ref), resultNumbers(["results_rows_shown"])]);
  if (!got) notFound();
  if (got === "error" || !n) return <ErrorState title="These results didn't load" body="Try again in a minute." />;
  const rates = ratesOf(got.rows);
  const rows = got.rows.slice(0, n.results_rows_shown);
  return (
    <>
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
    </>
  );
}
