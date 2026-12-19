import type { Metadata } from "next";
import Link from "next/link";
import { boardLabel, disciplines, prcaBoardSums, prcaGapLabel, standings, standingsBoards, type PrcaSum } from "../data/published-read";
import { buttonClass } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { FreshBadge } from "../components/fresh-badge";
import { boardSource } from "../domain/freshness";
import { Field, Select } from "@/components/care/fields";
import { ResultsTabs } from "../components/results-tabs";
import { count, historyHref, usd } from "../components/format";

import { need } from "@core/data/need";
import { NUM } from "../config/limits";
import { resultsRules } from "../data/rules";
export const standingsMetadata: Metadata = { title: "Standings" };


// Standings and leaderboards: pick a board and a season, see who leads and what money counts.
export async function StandingsPage({ searchParams }: { searchParams: Promise<{ board?: string; season?: string }> }) {
  const sp = await searchParams;
  const [b, d, rules] = await Promise.all([standingsBoards(), disciplines(), resultsRules()]);
  const groups = rules.list("board_groups");
  const names = d.ok ? Object.fromEntries(d.data.map((x) => [x.id, x.name])) : {};
  const header = (
    <>
      <PageHeader title="Results" sub="Standings and leaderboards from published results. Tap a name to see every result behind it." />
      <ResultsTabs current="standings" />
      <p><a href="/results/points" className="inline-flex min-h-12 items-center font-semibold underline">Season points as posted by each series</a></p>
    </>
  );
  if (!b.ok) return <div className="mx-auto grid max-w-[1000px] gap-4">{header}<ErrorState title={b.offline ? "Published results aren't connected yet" : "Standings can't be read right now"} body={b.error} /></div>;
  if (!b.data.length) return <div className="mx-auto grid max-w-[1000px] gap-4">{header}<EmptyState icon="ribbon" title="No standings yet" body="Boards appear here once published results are summed up." /></div>;

  const labelled = b.data.map((x) => ({ ...x, label: boardLabel(x.board, names) }));
  const board = labelled.find((x) => x.board === sp.board) ?? labelled.find((x) => x.board === "barrel_horses") ?? need(labelled[0], "standings board");
  const season = board.seasons.includes(Number(sp.season)) ? Number(sp.season) : (board.seasons[0] ?? 0);
  const isPrca = board.board.startsWith("prca_");
  const [rows, sumsRes] = season
    ? await Promise.all([standings(board.board, season), isPrca ? prcaBoardSums(board.board, season) : Promise.resolve(null)])
    : [null, null];
  const sums = new Map<string, PrcaSum>(sumsRes?.ok ? sumsRes.data.map((x) => [x.ref, x]) : []);

  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {header}
      <FreshBadge source={rules.sources.find((x) => x.results_key === boardSource(board.board))} />
      <form method="get" aria-label="Pick a board and season" className="grid grid-cols-1 gap-3 rounded-[16px] border border-line bg-side p-3.5 md:grid-cols-[2fr_1fr_auto] md:items-end">
        <Field label="Board" htmlFor="st-board">
          <Select id="st-board" name="board" defaultValue={board.board}>
            {groups.map((g) => {
              const list = labelled.filter((x) => x.label.group === g.item_key).sort((a, c) => a.label.title.localeCompare(c.label.title));
              return list.length ? <optgroup key={g.item_key} label={g.label}>{list.map((x) => <option key={x.board} value={x.board}>{x.label.title}</option>)}</optgroup> : null;
            })}
          </Select>
        </Field>
        <Field label="Season" htmlFor="st-season">
          <Select id="st-season" name="season" defaultValue={String(season ?? "")}>
            {board.seasons.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </Field>
        <button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto")}><Icon name="filter" size={20} />Show</button>
        <p className="text-[14.5px] text-muted md:col-span-3">Seasons listed are for the board shown now. A new board starts at its latest season.</p>
      </form>

      <section aria-labelledby="board-h" className="grid gap-3">
        <div>
          <h2 id="board-h">{board.label.title}{season ? `, ${season}` : ""}</h2>
          <p className="text-[14.5px] text-muted">{groups.find((g) => g.item_key === board.label.group)?.label ?? ""}</p>
        </div>
        <Card tone="cream" className="text-[15.5px]"><span className="font-semibold">What money counts: </span>{board.label.note || "Money as published by the source."}</Card>
        {!rows ? (
          <EmptyState icon="ribbon" title="No seasons on this board yet" />
        ) : !rows.ok ? (
          <ErrorState title="This board didn't load" body={rows.error} />
        ) : !rows.data.length ? (
          <EmptyState icon="ribbon" title={`No standings for ${season} yet`} body="Pick another season or board." />
        ) : (
          <ol className="divide-y divide-line rounded-[16px] border border-line bg-card" aria-label={`${board.label.title} ${season} standings`}>
            {rows.data.map((r) => {
              const inner = (
                <>
                  <span className="w-12 shrink-0 text-[20px] font-bold num">{r.rank}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block font-semibold long-text${r.ref ? " underline" : ""}`}>{r.name}</span>
                    <span className="block text-[14.5px] text-muted">{[r.kind === "horse" ? "Horse" : "Rider", r.detail, r.results != null ? `${count(r.results)} results` : null].filter(Boolean).join(" · ")}</span>
                    {isPrca && <PrcaBeside official={r.money} sum={r.ref ? sums.get(r.ref) : undefined} />}
                  </span>
                  <span className="shrink-0 font-bold num">{r.money != null ? usd(r.money) : ""}</span>
                </>
              );
              return (
                <li key={`${r.rank}-${r.ref ?? r.name}`}>
                  {r.ref ? <Link href={historyHref(r.kind, r.src, r.ref, r.name)} className="flex min-h-14 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-side md:px-5">{inner}</Link>
                    : <div className="flex min-h-14 items-center gap-3 px-4 py-2.5 md:px-5">{inner}</div>}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

// Under each PRCA name: the rodeo results we hold for the season, beside the official total.
function PrcaBeside({ official, sum }: { official: number | null; sum: PrcaSum | undefined }) {
  if (!sum) return <span className="block text-[14px] text-muted" data-testid="prca-beside">Rodeo results we have: not added up yet</span>;
  // Team roping boards are split by side, but PRCA gives one combined team roping total per roper: compare with that.
  const combined = official != null && Math.abs(sum.official - official) >= NUM.centsTolerance;
  return (
    <span className="block text-[14px] text-muted" data-testid="prca-beside">
      Rodeo results we have: <span className="font-semibold text-ink num">{usd(sum.our_sum)}</span>
      {combined ? ` (heading + heeling together; official together ${usd(sum.official)})` : ""}
      {`, ${prcaGapLabel(sum.official, sum.our_sum, usd)}`}
      {sum.inferred ? ` (includes ${usd(sum.inferred)} estimated)` : ""}
    </span>
  );
}
