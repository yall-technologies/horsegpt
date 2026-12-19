import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { challenges } from "../data/statbook-read";
import { Act } from "../components/act";
import { Block, Frame, Line } from "../components/frame";
import { day } from "../components/format";

export const challengesMetadata: Metadata = { title: "Challenges" };
const BACK = "/results/challenges";

// R28 (W46): barn and friend challenges scored from real runs (most checks, most runs, fastest...). Kinds are an
// Admin list; the member cap is an Admin setting. Points only, never money (BET-1).
export async function ChallengesPage() {
  const rules = await resultsRules();
  const kinds = rules.list("challenge_kinds");
  const c = await challenges(rules.setting("results_history_shown") ?? 0);
  return (
    <Frame title="Challenges" tab="challenges" off={!rules.on("results_challenges")} sub="Start a season challenge with your barn or friends. Scored from real runs.">
      <Block title="Challenges" n={c.challenges.rows.length}>
        {!c.challenges.rows.length ? <EmptyState icon="trophy" title="No challenges yet" body="Start one below and share it." /> : (
          <ul className="divide-y divide-line">{c.challenges.rows.map((x) => {
            const people = c.members.rows.filter((m) => m.challenge_id === x.id).sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
            const joined = people.some((m) => m.member_id === c.me);
            return (
              <Line key={x.id}>
                <div className="min-w-0 flex-1"><p className="font-semibold">{x.title}</p>
                  <p className="text-[14.5px] text-muted">{kinds.find((k) => k.item_key === x.kind)?.label ?? x.kind} · {day(x.starts_on)} to {day(x.ends_on)} · {people.length} in</p></div>
                {joined ? <span className="text-muted">You&apos;re in</span> : <Act act="challenge_join" back={BACK} values={{ challenge: x.id }} submit="Join" />}
              </Line>
            );
          })}</ul>
        )}
      </Block>
      <Block title="Start a challenge">
        <Act act="challenge_start" back={BACK} submit="Start" variant="primary">
          <div className="grid gap-2 md:grid-cols-4">
            <label className="field">Name<input name="title" required className="input" /></label>
            <label className="field">Scored by<select name="kind" className="input">{kinds.map((k) => <option key={k.item_key} value={k.item_key}>{k.label}</option>)}</select></label>
            <label className="field">Starts<input type="date" name="starts" required className="input" /></label>
            <label className="field">Ends<input type="date" name="ends" required className="input" /></label>
          </div>
        </Act>
      </Block>
    </Frame>
  );
}
