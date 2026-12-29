import Link from "next/link";
import { Badge } from "@core/ui";
import { cx } from "@core/ui/cx";
import type { Targets } from "../server/ai-monitor";
import { mark, newestReal, seconds, type Mark, type Part, type AnswerTimes, type TestRun } from "../domain/ai-monitor";
import { NotOnYet, Section, num } from "./bits";

export const NOT_YET = "Not recorded yet";
export const MARK: Record<Mark, { tone: "ok" | "danger" | "neutral"; word: string }> = {
  met: { tone: "ok", word: "Target met" }, missed: { tone: "danger", word: "Target missed" }, unknown: { tone: "neutral", word: NOT_YET },
};
export const one = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

const SHORT: Record<string, string> = { seconds: "s", "tokens a second": "tokens a second" };

function Target({ label, now, unit, target, more = false, why }: { label: string; now: number | null; unit: string; target: number; more?: boolean; why?: string }) {
  const is = mark(now, target, more ? "more" : "less");
  return (
    <li className={cx("grid content-start gap-1 rounded-[16px] border bg-card p-4", is === "missed" ? "border-error-line" : "border-line")}>
      <h3 className="text-[15px] font-semibold text-muted">{label}</h3>
      <p className="text-[28px] font-bold leading-tight tabular-nums">{now == null ? <span className="text-[17px]">{NOT_YET}</span> : <>{one(now)} <span className="text-[15px] font-semibold text-muted">{unit}</span></>}</p>
      <p className="text-[14px] text-muted"><span>Target:</span> <span className="tabular-nums">{num(target)}</span> {SHORT[unit] && <><span>{SHORT[unit]}</span> </>}<span>{more ? "or more" : "or less"}</span></p>
      {is !== "unknown" && <p><Badge tone={MARK[is].tone}>{MARK[is].word}</Badge></p>}
      {now == null && why && <p className="text-[14px] text-muted">{why}</p>}
    </li>
  );
}

/** Each target Admin set, beside the real number, with a plain mark. A number nobody measured is never marked as met. */
export function AiTargets({ targets, times, runs }: { targets: Targets | null; times: AnswerTimes | null; runs: TestRun[] }) {
  const wrong = (kind: Part) => newestReal(runs, kind)?.wrong ?? null;
  const later = "No finished chat answer in these days has its times yet.";
  const perSecond = times?.tokens_per_second;
  return (
    <Section id="targets" title="Targets" sub="The number now, beside the target Admin set. Speed covers the days picked below. Wrong answers come from the newest saved test on a real AI."
      action={<Link href="/admin/settings#ai-targets" className="inline-flex min-h-11 items-center font-semibold">Change the targets</Link>}>
      {!targets ? <NotOnYet what="The AI targets" /> : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Target label="Chat: something on the screen" unit="seconds" now={seconds(times?.sign_typical_ms)} target={targets.ai_target_on_screen_seconds} why={later} />
          <Target label="Chat: first word, typical" unit="seconds" now={seconds(times?.first_typical_ms)} target={targets.ai_target_first_word_seconds} why={later} />
          <Target label="Chat: first word, slow end" unit="seconds" now={seconds(times?.first_slow_ms)} target={targets.ai_target_first_word_slow_seconds} why={later} />
          <Target label="Chat: whole answer, typical" unit="seconds" now={seconds(times?.total_typical_ms)} target={targets.ai_target_answer_seconds} why={later} />
          <Target label="Chat: writing speed, typical" unit="tokens a second" more now={perSecond == null ? null : Number(perSecond)} target={targets.ai_target_tokens_per_second} why="This needs an answer made in one AI call, with its times." />
          <Target label="Chat: wrong answers, newest test" unit="wrong" now={wrong("chat")} target={targets.ai_target_chat_wrong} why="No test on a real AI is saved yet." />
          <Target label="Paper reader: wrong papers, newest test" unit="wrong" now={wrong("paper")} target={targets.ai_target_paper_wrong} why="No test on a real AI is saved yet." />
        </ul>
      )}
    </Section>
  );
}
