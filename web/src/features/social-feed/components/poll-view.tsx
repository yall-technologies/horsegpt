import type { Poll } from "@/lib/social-card";
import { cx } from "@core/ui/cx";
import { votePoll } from "../actions/vote-poll";
import { LocalTime } from "./local-time";
import { QuickForm } from "./quick-form";

const FULL = 100;

/** A poll: tap an answer to vote or to change it; the counts show once you voted or it closed. */
export function PollView({ post, poll }: { post: string; poll: Poll }) {
  const share = (n: number) => (poll.total ? Math.round((n / poll.total) * FULL) : 0);
  return (
    <section aria-label="Poll" className="grid gap-2 rounded-[14px] border border-line bg-side p-3.5">
      <ul className="grid gap-2">
        {poll.options.map((text, i) => {
          const choice = i + 1, votes = poll.counts?.[i], mine = poll.mine === choice;
          const inside = (
            <>
              {votes !== undefined && <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-teal-soft" style={{ width: `${share(votes)}%` }} />}
              <span className="relative min-w-0 flex-1 text-left long-text">{text}{mine && <span className="text-muted"> · your vote</span>}</span>
              {votes !== undefined && <span className="num relative">{share(votes)}%<span className="sr-only">, {votes} votes</span></span>}
            </>
          );
          const row = cx("relative flex min-h-12 w-full items-center gap-3 overflow-hidden rounded-[12px] border-[1.5px] bg-card px-3.5 py-2 font-semibold", mine ? "border-ink" : "border-line");
          return (
            <li key={choice}>
              {poll.closed ? <div className={row}>{inside}</div> : (
                <QuickForm action={votePoll} hidden={{ post, choice: String(choice) }}>
                  <button type="submit" aria-pressed={mine} className={cx(row, "hover:bg-soft")}>{inside}</button>
                </QuickForm>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-[14.5px] text-muted">{poll.total} {poll.total === 1 ? "vote" : "votes"} · {poll.closed ? "Closed" : poll.ends_at ? <>Open until <LocalTime at={poll.ends_at} /></> : "Not open yet"}</p>
    </section>
  );
}
