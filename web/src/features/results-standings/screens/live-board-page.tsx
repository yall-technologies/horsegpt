import type { Metadata } from "next";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { resultsRules } from "../data/rules";
import { liveBoard } from "../data/live-read";
import { groupBoard, statusWord } from "../domain/live-board";
import { Act } from "../components/act";
import { AutoRefresh } from "../components/auto-refresh";
import { RoundsPanel } from "../components/rounds-panel";
import { ShareRun } from "../components/share-run";
import { Block, Frame, Line } from "../components/frame";
import { day, param, usd } from "../components/format";

export const liveBoardMetadata: Metadata = { title: "Live results" };
const UUID = /^[0-9a-f-]{36}$/i;

// W19 live leaderboard: one event's placings as they post, each class with its Unofficial or Official label, the
// arena status the producer set, a Follow button, and a refresh that runs only while the screen is open.
export async function LiveBoardPage({ params }: { params: Promise<{ event: string }> }) {
  const { event: raw } = await params;
  const eventId = param(raw);
  const rules = await resultsRules();
  const off = !rules.on("results_live");
  if (!UUID.test(eventId)) {
    return <Frame title="Live results" tab="mine" sub="Placings as they post."><EmptyState icon="flag" title="No event here" body="This link doesn't point to an event." /></Frame>;
  }
  const b = off ? null : await liveBoard(eventId, rules.setting("results_live_board_rows") ?? 0);
  const name = b?.head?.name ?? "Live results";
  const where = [b?.head?.city, b?.head?.state].filter(Boolean).join(", ");
  const groups = groupBoard(b?.lines ?? []);
  const back = `/results/live/${eventId}`;
  return (
    <Frame title={name} tab="mine" off={off} sub={[where, b?.head?.starts_on ? day(b.head.starts_on) : null].filter(Boolean).join(" · ") || "Placings as they post."}>
      {b && !b.ok ? <ErrorState title="This board didn't load" body="Pull down or try again in a moment." /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <AutoRefresh seconds={rules.setting("results_live_refresh_seconds") ?? 0} />
        {rules.on("results_arena_status") ? <a href={`/results/live/${eventId}/arenas`} className="inline-flex min-h-12 items-center font-semibold underline">Arenas and program</a> : null}
        {rules.on("results_follows") && b?.head ? (
          <Act act="follow" back={back} values={{ kind: "event", ref: eventId, label: b.head.name }} submit="Follow this event" />
        ) : null}
      </div>
      {rules.on("results_arena_status") && b?.head?.arena_status ? (
        <p className="rounded-[12px] border border-line bg-soft p-3"><span className="font-semibold">Arena: {b.head.arena_status}</span>
          {b.head.arena_note ? ` · ${b.head.arena_note}` : ""}</p>
      ) : null}
      {!groups.length ? <EmptyState icon="clock" title="No placings posted yet" body="This board fills in by itself as the producer posts each class." /> : null}
      {groups.map((g) => (
        <Block key={g.title} title={g.title} n={g.lines.length}>
          <p>{g.unofficial ? <Badge tone="warn">{g.unofficial} unofficial, can still change</Badge> : <Badge tone="ok">Official</Badge>}</p>
          <ol className="divide-y divide-line">{g.lines.map((l) => (
            <Line key={l.id}>
              <span className="w-12 font-semibold num">{l.place ?? "–"}</span>
              <span className="min-w-0 flex-1"><span className="font-semibold">{l.rider ?? "Rider not listed"}</span>
                {l.horse ? <span className="text-muted"> on {l.horse}</span> : null}{l.back ? <span className="text-muted"> · #{l.back}</span> : null}</span>
              {l.score != null && rules.on("results_scorecards")
                ? <a className="num underline" href={`/results/run/${encodeURIComponent(`result:${l.id}`)}/scorecard`}>{l.score} pts</a>
                : <span className="num">{l.timeText ?? (l.score != null ? `${l.score} pts` : l.noTime ?? "")}</span>}
              {l.moneyCents > 0 ? <span className="num">{usd(l.moneyCents / 100)}</span> : null}
              {rules.on("results_run_media") ? <a className="underline" href={`/results/run/${encodeURIComponent(`result:${l.id}`)}/media`} aria-label={`Video and splits for ${l.rider ?? "this run"}`}>Video</a> : null}
              {rules.on("results_share_cards") && l.place != null ? <ShareRun resultId={l.id} link={back} title={`${l.rider ?? "A run"} at ${name}`} /> : null}
              {l.status !== "official" ? <Badge tone={l.status === "unofficial" ? "warn" : "neutral"}>{statusWord(l.status)}</Badge> : null}
            </Line>
          ))}</ol>
        </Block>
      ))}
      {groups.length ? (
        <RoundsPanel lines={b?.lines ?? []} divisions={b?.divisions ?? []}
          show={{ pay: rules.on("results_projected_pay"), timeNeeded: rules.on("results_time_needed"), topRows: rules.setting("results_top_money_rows") ?? 0 }} />
      ) : null}
    </Frame>
  );
}
