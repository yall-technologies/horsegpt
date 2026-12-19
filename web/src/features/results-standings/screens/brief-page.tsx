import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { myBrief } from "../data/brief-read";
import { briefLine } from "../domain/brief";
import { Block, Frame } from "../components/frame";
import { ReadAloud } from "../components/read-aloud";
import { day } from "../components/format";

export const briefMetadata: Metadata = { title: "Daily brief" };

// W49 (R32): what happened with my follows, written once a day by the AI with a line number on every figure, the
// numbered lines underneath as its sources, and Read it to me. AI down: the plain list of new results.
export async function BriefPage() {
  const rules = await resultsRules();
  const off = !rules.on("results_brief");
  const b = off ? null : await myBrief(rules);
  return (
    <Frame title="Daily brief" tab="following" off={off} sub={b ? `${day(b.date)}. Every figure points at its line below.` : ""}>
      {b?.state === "none" ? <EmptyState icon="bell" title="Follow a horse or rider to get a daily brief" body="Tap Follow on any horse, rider or event." action={{ label: "Following", href: "/results/following" }} /> : null}
      {b?.state === "quiet" ? <EmptyState icon="ribbon" title="Nothing new from your follows" body="Your brief fills in when results post." /> : null}
      {b?.state === "ai" && b.body ? (
        <Block title="Your brief">
          <p className="whitespace-pre-line text-[17px] leading-7">{b.body}</p>
          <ReadAloud text={b.body} />
        </Block>
      ) : null}
      {b?.state === "plain" ? <p className="text-muted">The brief writer isn&apos;t answering right now, so here are the new results as a list.</p> : null}
      {b && b.lines.length ? (
        <Block title="Sources" n={b.lines.length}>
          <ol className="grid gap-1 text-[15px]">{b.lines.map((l, i) => <li key={l.key}>{briefLine(l, i + 1)}</li>)}</ol>
        </Block>
      ) : null}
    </Frame>
  );
}
