import Link from "next/link";
import { BackLink } from "@/components/entities/bits";
import { ActionForm } from "@/components/community/action-form";
import { MoneyCell } from "@/components/results/money-cell";
import { SRC_LABEL, day, eventHref, historyHref, timeOrScore } from "@/components/results/format";
import { callName, listHorses } from "@/lib/data/care";
import { placeLabel, roundLabel } from "@/lib/data/results-read";
import { divisionLabel } from "@/lib/division-words";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { saveFavorite } from "../actions/save-favorite";
import { favoritesAt, myMarks, votesFor, votesOn } from "../data/members";
import { oneRun } from "../data/one-run";
import { resultNumbers } from "../data/numbers";
import { readRunName } from "../domain/run-key";
import { FixNote } from "./fix-note";
import { RunCheer } from "./run-cheer";
import { RunChecks } from "./run-checks";
import { RunMarkForm } from "./run-mark-form";
import { RunVideos } from "./run-videos";
import { SharePage } from "./share-page";

const Frame = ({ children }: { children: React.ReactNode }) => <div className="mx-auto grid max-w-[1000px] gap-5"><BackLink href="/results/find">Find results</BackLink>{children}</div>;

/** One published run on its own page: what it says, whether it's right, and what I want to keep with it. */
export async function RunPage({ params }: { params: Promise<{ run: string }> }) {
  const { run: token } = await params;
  const name = readRunName(token);
  const got = name ? await oneRun(name) : null;
  if (got?.state === "error") return <Frame><ErrorState title="This run didn't load" body={got.why} /></Frame>;
  if (!name || got?.state !== "ok") {
    return <Frame><EmptyState icon="flag" title="We can't find this run" body="The show may have corrected its results since this link was made." action={name ? { label: "Open the show", href: eventHref(name.src, name.event_ref) } : { label: "Find results", href: "/results/find" }} /></Frame>;
  }
  const me = await getMe();
  const [marks, votes, picks, horses, open, rules, videosOn] = me
    ? await Promise.all([myMarks(), votesOn([got.key]), favoritesAt(`${name.src}:${name.event_ref}`), listHorses(), readLiveFlag("results_member_checks"), resultNumbers(["results_confirms_needed", "results_videos_shown"]), readLiveFlag("results_videos")])
    : [null, null, null, null, false, null, false];
  const l = got.line;
  const date = got.show?.start_date ?? null;
  const show = got.show?.name ?? "Show";
  const title = [placeLabel(l.place), l.rider ?? l.horse].filter(Boolean).join(", ");
  const who = [["Rider", l.rider, l.rider_ref, "rider"], ["Horse", l.horse, l.horse_ref, "horse"]] as const;
  const facts: [string, string | null][] = [["Class", l.class_name], ["Division", divisionLabel(l.division)], ["Round", roundLabel(l.go_round)], ["Place", placeLabel(l.place)], ["Time or score", timeOrScore(l.time_sec, l.score)]];
  const pick = picks?.find((p) => p.run_key === got.key);
  const label = [l.rider, l.horse, show, l.class_name].filter(Boolean).join(" · ");
  return (
    <Frame>
      <PageHeader title={title} sub={<><Link href={eventHref(name.src, name.event_ref)} className="underline">{show}</Link> · {day(date)}</>} />
      <SharePage path={`/results/run/${token}`} what={title} />
      <section aria-label="This run" className="rounded-[16px] border border-line bg-card p-4 md:p-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {who.map(([word, text, ref, kind]) => text && (
            <div key={word}><dt className="text-[14px] text-muted">{word}</dt><dd className="text-[17px] font-semibold long-text">{ref && !(name.src === "prca" && kind === "horse") ? <Link href={historyHref(kind, name.src, ref, text)} className="inline-flex min-h-11 items-center underline">{text}</Link> : text}</dd></div>
          ))}
          {facts.map(([k, v]) => v && <div key={k}><dt className="text-[14px] text-muted">{k}</dt><dd className="text-[17px] font-semibold long-text num">{v}</dd></div>)}
          <div><dt className="text-[14px] text-muted">Money</dt><dd className="text-[17px]"><MoneyCell money={l.money} source={null} /></dd></div>
          <div><dt className="text-[14px] text-muted">Source</dt><dd>{l.source_url ? <a href={l.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline">{SRC_LABEL[name.src]}<span className="sr-only"> (opens a new tab)</span></a> : SRC_LABEL[name.src]}</dd></div>
        </dl>
      </section>
      {me && <RunCheer token={token} runKey={got.key} />}
      {me && videosOn && rules && <RunVideos token={token} runKey={got.key} most={rules.results_videos_shown} />}
      {me && votes && (
        <RunChecks token={token} votes={votesFor(votes, got.key)} needed={rules?.results_confirms_needed ?? null} open={open}
          target={{ kind: "result", id: got.key, label, imported: true, postedAt: date, current: { placing: l.place, time: l.time_sec ? String(l.time_sec) : null, money: l.money == null ? null : String(l.money), date, horse: l.horse, rider: l.rider } }} />
      )}
      <FixNote sourceUrl={l.source_url} />
      {me && picks && (
        <section aria-labelledby="fav-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
          <h2 id="fav-h" className="text-[19px]">Run of the show</h2>
          <p className="text-[15.5px]"><span>Members who picked this run:</span> <strong className="num" data-testid="pick-count">{pick?.votes ?? 0}</strong></p>
          <ActionForm key={String(pick?.mine)} action={saveFavorite} hidden={{ run: token, off: pick?.mine ? "1" : "0" }} submit={pick?.mine ? "Take my pick back" : "Pick this run"} variant="secondary" />
        </section>
      )}
      {me && (marks ? <RunMarkForm token={token} label={label} date={date} mark={marks.find((m) => m.run_key === got.key) ?? null} horses={(horses?.rows ?? []).map((h) => ({ id: h.id, name: callName(h) }))} />
        : <ErrorState title="Your notes didn't load" body="Try again in a minute." />)}
    </Frame>
  );
}
