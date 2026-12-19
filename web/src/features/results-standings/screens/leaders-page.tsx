import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { boardsWithLastSnapshot } from "../data/statbook-read";
import { standings, standingsBoards } from "../data/published-read";
import { Block, Frame, Line } from "../components/frame";
import { usd } from "../components/format";
import { movement, moveWords } from "../domain/movement";
import { track } from "../data/telemetry";

export const leadersMetadata: Metadata = { title: "Leaders" };

// R23 (W38, W43): the top of every standings board, how each name moved since the last snapshot, and the
// qualification line where the association has one. How many names show is an Admin setting.
export async function LeadersPage() {
  track("leaders_views");
  const rules = await resultsRules();
  const top = rules.setting("results_leaders_top_n") ?? 0;
  const [cat, pub] = await Promise.all([boardsWithLastSnapshot(rules.setting("results_history_rows") ?? 0), standingsBoards()]);
  const seasons = new Map((pub.ok ? pub.data : []).map((b) => [b.board, Math.max(...b.seasons)]));
  const shown = cat.boards.rows.filter((b) => seasons.has(b.id));
  const lists = await Promise.all(shown.map((b) => standings(b.id, seasons.get(b.id) ?? 0)));
  return (
    <Frame title="Leaders" tab="leaders" off={!rules.on("results_leaders")} sub="The top of every board, who moved since the last update, and who is inside the line.">
      {!shown.length ? <EmptyState icon="trophy" title="No boards yet" body="Boards show here once standings are loaded." /> : shown.map((b, i) => {
        const l = lists[i];
        const now = l?.ok ? l.data.slice(0, top) : [];
        const moved = movement(now, cat.last.get(b.id) ?? [], b.qualify_count);
        return (
          <Block key={b.id} title={`${b.title} ${seasons.get(b.id) ?? ""}`}>
            {b.qualify_count ? <p className="text-muted">Top {b.qualify_count} {b.cut_label ?? "qualify"}.</p> : null}
            <ol className="divide-y divide-line">{moved.map((m, j) => (
              <Line key={`${b.id}-${m.rank}`}>
                <span className="w-10 num">{m.rank}</span>
                <span className="min-w-0 flex-1">{m.name}{m.inside === false && moved[j - 1]?.inside ? <span className="ml-2 text-muted">(line)</span> : null}</span>
                <span className="text-muted">{moveWords(m)}</span>
                <span className="num">{now[j]?.money != null ? usd(now[j]?.money ?? 0) : ""}</span>
              </Line>
            ))}</ol>
            {b.official_url ? <Link className="link" href={b.official_url}>Official standings</Link> : null}
          </Block>
        );
      })}
    </Frame>
  );
}
