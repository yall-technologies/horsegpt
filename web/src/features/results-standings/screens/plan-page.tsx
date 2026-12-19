import type { Metadata } from "next";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { resultsRules } from "../data/rules";
import { planInputs } from "../data/plan-read";
import { planEvents } from "../domain/plan";
import { Block, Frame, Line } from "../components/frame";
import { day, usd } from "../components/format";
import { LIST } from "../config/limits";
import { track } from "../data/telemetry";

export const planMetadata: Metadata = { title: "Where to enter" };
const CENTS = 100;

// W22 (R planner): upcoming events ranked from your own results (where you've cashed, what you run), each with the
// reason in plain words; the AI plans a whole season in chat from the same results.
export async function PlanPage() {
  track("planner_adds");
  const rules = await resultsRules();
  const off = !rules.on("results_where_to_enter");
  const today = new Date().toISOString().slice(0, "yyyy-mm-dd".length);
  const p = off ? null : await planInputs(today, rules.setting("results_event_search_rows") ?? 0, LIST.myRuns);
  const rows = p ? planEvents(p.events, p.runs) : [];
  return (
    <Frame title="Where to enter" tab="today" off={off} sub="Upcoming events, ranked from your own results. Stats from real results only.">
      <p><ButtonLink href={`/chat?q=${encodeURIComponent("Plan my season from my results: where should I enter next?")}`} variant="secondary" icon="chat">Ask HorseGPT to plan my season</ButtonLink></p>
      {p && !p.ok ? <ErrorState title="Events didn't load" body="Try again in a moment." /> : null}
      {!rows.length ? <EmptyState icon="calendar" title="No upcoming events yet" body="When producers post events, the best fits for you show here first." /> : (
        <Block title="Upcoming" n={rows.length}>
          <ul className="divide-y divide-line">{rows.map((r) => (
            <Line key={r.id}>
              <span className="min-w-0 flex-1">{r.slug ? <a href={`/events/${r.slug}`} className="font-semibold underline">{r.name}</a> : <span className="font-semibold">{r.name}</span>}
                <span className="block text-[14.5px] text-muted">{[day(r.starts_on), r.city].filter(Boolean).join(" · ")} · {r.why}</span></span>
              {r.pastMoneyCents > 0 ? <span className="num">{usd(r.pastMoneyCents / CENTS)} won here</span> : null}
              {r.bestPlace != null ? <span className="num">Best place {r.bestPlace}</span> : null}
            </Line>
          ))}</ul>
        </Block>
      )}
    </Frame>
  );
}
