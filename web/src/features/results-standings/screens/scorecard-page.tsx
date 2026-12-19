import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { resultsRules } from "../data/rules";
import { scorecard } from "../data/scorecard-read";
import { cardOf, partsOf } from "../domain/scorecard";
import { Block, Frame } from "../components/frame";
import { param } from "../components/format";

export const scorecardMetadata: Metadata = { title: "Scorecard" };
const KINDS = ["app_run", "result", "published"];

// W39 (R24): each judge's total, maneuver or obstacle scores, penalties and phase for one run. The link carries
// "<kind>:<ref>". Missing judges show as dashes with a note; a source without scorecards says so.
export async function ScorecardPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = param((await params).id);
  const cut = raw.indexOf(":");
  const kind = raw.slice(0, cut), ref = raw.slice(cut + 1);
  const rules = await resultsRules();
  const off = !rules.on("results_scorecards");
  const r = off || cut < 1 || !KINDS.includes(kind) || !ref ? null : await scorecard(kind, ref);
  const card = cardOf(r?.rows ?? []);
  const dash = "–";
  return (
    <Frame title="Scorecard" tab="find" off={off} sub="How this score was made, judge by judge, as the source posted it.">
      {r && !r.ok ? <ErrorState title="This scorecard didn't load" body="Try again in a moment." /> : null}
      {!card.judges.length ? <EmptyState icon="ribbon" title="No scorecard" body="This source does not publish scorecards." /> : (
        <Block title="Judges" n={card.judges.length}>
          {card.missing ? <p className="text-muted">{card.missing} judge {card.missing === 1 ? "card is" : "cards are"} missing from the source; shown as dashes.</p> : null}
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Judge scores, scrolls sideways">
            <table className="w-full text-[15px]">
              <thead><tr><th className="text-left">Judge</th>{card.labels.map((l) => <th key={l} className="text-right">{l}</th>)}<th className="text-right">Penalties</th><th className="text-right">Total</th></tr></thead>
              <tbody>{card.judges.map((j, i) => {
                const parts = j ? new Map(partsOf(j).map((p) => [p.label, p.score])) : new Map<string, number | null>();
                return (
                  <tr key={i} className="border-t border-line">
                    <th scope="row" className="py-2 text-left font-semibold">{j?.judge_ref ? <Link className="underline" href={`/results/judge/${encodeURIComponent(j.judge_ref)}`}>{j.judge_name ?? `Judge ${j.judge_no ?? i + 1}`}</Link> : j?.judge_name ?? `Judge ${j?.judge_no ?? i + 1}`}{j?.phase ? <span className="block text-[14px] text-muted">{j.phase}</span> : null}</th>
                    {card.labels.map((l) => <td key={l} className="text-right num">{parts.get(l) ?? dash}</td>)}
                    <td className="text-right num">{j?.penalties ?? dash}</td>
                    <td className="text-right font-semibold num">{j?.total ?? dash}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {card.judges.find((j) => j?.source_url)?.source_url ? <a className="underline" href={card.judges.find((j) => j?.source_url)!.source_url!} target="_blank" rel="noopener noreferrer">Source</a> : null}
        </Block>
      )}
    </Frame>
  );
}
