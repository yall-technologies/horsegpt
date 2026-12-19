import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { judgeRecord } from "../data/scorecard-read";
import { judgeSpread } from "../domain/scorecard";
import { Block, Frame, Line } from "../components/frame";
import { count, param } from "../components/format";
import { NUM } from "../config/limits";

export const judgeMetadata: Metadata = { title: "Judge" };

// W39 judge page: the runs a judge scored and how far each of their totals sat from the rest of the panel.
// Numbers only, as posted; no rating of the judge.
export async function JudgePage({ params }: { params: Promise<{ ref: string }> }) {
  const ref = param((await params).ref);
  const rules = await resultsRules();
  const off = !rules.on("results_scorecards");
  const r = off ? null : await judgeRecord(ref, rules.setting("results_history_shown") ?? 0);
  const name = r?.rows.find((x) => x.judge_name)?.judge_name ?? "Judge";
  const spread = new Map(judgeSpread(r?.rows ?? [], r?.panel ?? []).map((s) => [s.run_ref, s.diff]));
  return (
    <Frame title={name} tab="find" off={off} sub="Runs this judge scored, and each total beside the panel's average.">
      {!r?.rows.length ? <EmptyState icon="ribbon" title="No scorecards for this judge" body="Sources that publish scorecards show each judge here." /> : (
        <Block title="Runs scored" n={r.rows.length}>
          <ul className="divide-y divide-line">{r.rows.map((x, i) => {
            const d = spread.get(x.run_ref);
            return (
              <Line key={i}>
                <Link className="flex-1 underline" href={`/results/run/${encodeURIComponent(`${x.run_kind}:${x.run_ref}`)}/scorecard`}>{x.phase ?? "Run"} · {count(x.total ?? 0)}</Link>
                <span className="num text-muted">{d == null ? "Only judge on the card" : `${d >= 0 ? "+" : ""}${d.toFixed(NUM.timeDecimals - 1)} vs panel`}</span>
              </Line>
            );
          })}</ul>
        </Block>
      )}
    </Frame>
  );
}
