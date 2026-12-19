import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { reviewQueue } from "../data/statbook-read";
import { Act } from "../components/act";
import { Block, Frame, Line } from "../components/frame";
import { day } from "../components/format";

export const reviewMetadata: Metadata = { title: "Review runs" };
const BACK = "/results/review";

// R10 (W14): riders confirm or flag runs others added. The number of confirms that approves a run is an Admin
// setting; a flag sends it to an admin. Runs added by riders show "Added by rider" until approved, never "Official".
export async function ReviewPage() {
  const rules = await resultsRules();
  const need = rules.setting("results_confirmations_to_approve");
  const q = await reviewQueue(rules.setting("results_history_shown") ?? 0);
  return (
    <Frame title="Review runs" tab="review" off={!rules.on("results_review_votes")}
      sub={need ? `Were you there? ${need} confirms from other riders approve a run. A flag sends it to a reviewer.` : "Were you there? Confirm or flag runs other riders added."}>
      <Block title="Waiting for a check" n={q.rows.length}>
        {!q.ok ? <p role="alert">Runs can&apos;t be read right now. Try again in a minute.</p>
          : !q.rows.length ? <EmptyState icon="check" title="Nothing to check" body="Runs other riders add show here until enough people confirm them." />
          : <ul className="divide-y divide-line">{q.rows.map((r) => {
            const mine = q.mine.get(r.id);
            return (
              <Line key={r.id}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.rider_name ?? "Rider"}{r.horse_name ? ` on ${r.horse_name}` : ""}</p>
                  <p className="text-[14.5px] text-muted num">{[day(r.run_on), r.event_name, r.class_name, r.time_text, r.place ? `placed ${r.place}` : null].filter(Boolean).join(" · ")}</p>
                  <p className="text-[13.5px] text-muted">{r.verification === "pending" ? "Flagged, with a reviewer" : "Added by rider"}{mine ? ` · you ${mine === "confirm" ? "confirmed" : "flagged"} it` : ""}</p>
                </div>
                {mine ? <Act act="review_undo" back={BACK} values={{ run: r.id }} submit="Take back my vote" /> : (
                  <div className="flex flex-wrap gap-2">
                    <Act act="review_confirm" back={BACK} values={{ run: r.id }} submit="Yes, that's right" variant="primary" />
                    <Act act="review_flag" back={BACK} values={{ run: r.id }} submit="Flag it">
                      <label className="field">What&apos;s wrong?<input name="note" required minLength={5} className="input" /></label>
                    </Act>
                  </div>
                )}
              </Line>
            );
          })}</ul>}
      </Block>
    </Frame>
  );
}
