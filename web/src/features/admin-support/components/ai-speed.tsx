import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState, ErrorState } from "@core/ui";
import type { Loaded } from "@core/data/safe";
import { seconds, type AnswerTimes, type Part, type SpeedRow } from "../domain/ai-monitor";
import { DataTable, FilterLinks, NotOnYet, Section, day, num, td } from "./bits";
import { NOT_YET, one } from "./ai-targets";

const DAYS = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"]] as const;
const TRY_HEAD = ["Whole try, typical", "Whole try, slow end", "Tries", "Failed tries"];
const HEAD: Record<Part, string[]> = { chat: ["Whole answer, typical", "Whole answer, slow end", "First word, typical", "First word, slow end", ...TRY_HEAD], paper: TRY_HEAD };
const DAYS_SHOWN = 14;
export type AiView = { days: number; part: Part; model: string | null };
export const aiHref = ({ days, part, model }: AiView, at = "speed") =>
  `/admin/ai?days=${days}&part=${part}${model ? `&model=${encodeURIComponent(model)}` : ""}#${at}`;

const Time = ({ ms }: { ms: number | null }) => (ms == null ? <span className="text-muted">{NOT_YET}</span> : <span className="whitespace-nowrap"><span>{one(seconds(ms) ?? 0)}</span> <span>s</span></span>);

function Row({ name, r }: { name: ReactNode; r: SpeedRow }) {
  const cell = `${td} tabular-nums`;
  return (
    <tr>
      <th scope="row" className={`${td} min-w-32 font-normal long-text`}>{name}</th>
      {r.area === "chat" && [r.answer_typical_ms, r.answer_slow_ms, r.first_typical_ms, r.first_slow_ms].map((ms, i) => <td key={i} className={cell}><Time ms={ms} /></td>)}
      <td className={cell}><Time ms={r.try_typical_ms} /></td>
      <td className={cell}><Time ms={r.try_slow_ms} /></td>
      <td className={cell}>{num(r.tries)}</td>
      <td className={cell}>{r.failed > 0 ? <strong className="text-error">{num(r.failed)}</strong> : 0}</td>
    </tr>
  );
}

const DayTable = ({ caption, part, rows }: { caption: string; part: Part; rows: SpeedRow[] }) => (
  <DataTable caption={caption} head={["Day", ...HEAD[part]]}>
    {rows.map((r) => <Row key={r.day} name={<span>{day(r.day)}</span>} r={r} />)}
  </DataTable>
);

/** The steps between a question and its whole answer, and what one answer takes. Each number that isn't logged says so. */
function WhereTheTimeGoes({ t }: { t: AnswerTimes | null }) {
  const steps: [string, number | null | undefined, number | null | undefined][] = [
    ["Something on the screen", t?.sign_typical_ms, t?.sign_slow_ms], ["Before the AI is asked", t?.before_typical_ms, t?.before_slow_ms], ["Waiting on look-ups", t?.lookup_typical_ms, t?.lookup_slow_ms],
    ["First word", t?.first_typical_ms, t?.first_slow_ms], ["Whole answer", t?.total_typical_ms, t?.total_slow_ms]];
  const each: [string, number | string | null | undefined][] = [["AI calls", t?.ai_calls], ["Look-ups", t?.lookups], ["Tries", t?.tries], ["Tokens read", t?.tokens_read], ["Tokens written", t?.tokens_written]];
  const from: [string, number | undefined][] = [["The AI", t?.from_ai], ["The quick AI", t?.from_small_ai], ["A saved answer, no AI asked", t?.from_saved]];
  const small = (caption: string, head: string[], body: ReactNode) => (
    <table className="w-full table-fixed rounded-[16px] border border-line bg-card text-left text-[15px]">
      <caption className="sr-only">{caption}</caption>
      <thead className="text-[14px] text-muted"><tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-semibold">{h}</th>)}</tr></thead>
      <tbody>{body}</tbody>
    </table>
  );
  const line = (name: string, ...cells: ReactNode[]) => <tr key={name}><th scope="row" className={`${td} font-semibold`}>{name}</th>{cells.map((c, i) => <td key={i} className={`${td} tabular-nums`}>{c}</td>)}</tr>;
  const none = <span className="text-muted">{NOT_YET}</span>;
  return (
    <>
      <h3>Where the time goes in an answer</h3>
      <p className="text-[14px] text-muted">Counted from the moment the question reaches HorseGPT. Something on the screen is the first line sent back, so the trip to the phone isn&apos;t in it. Answers from before these times were kept are left out.</p>
      <p className="text-[15px]"><span>Finished answers with times:</span> <strong className="tabular-nums">{num(t?.answers ?? 0)}</strong></p>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {small("Where the time goes in an answer", ["Step", "Typical", "Slow end"], steps.map(([name, typical, slow]) => line(name, <Time ms={typical ?? null} />, <Time ms={slow ?? null} />)))}
        {small("What one answer takes", ["For each answer", "On average"], each.map(([name, n]) => line(name, n == null ? none : one(Number(n)))))}
        {t && small("Who answered", ["Answered by", "Answers"], from.map(([name, n]) => line(name, num(n))))}
      </div>
    </>
  );
}

/** How fast each AI is and how that moves from day to day, read from the usage log. */
export function AiSpeed({ view, speed, times }: { view: AiView; speed: Loaded<SpeedRow>; times: Loaded<AnswerTimes> }) {
  const mine = speed.rows.filter((r) => r.area === view.part);
  const all = mine.find((r) => !r.model && !r.day);
  const models = mine.filter((r) => r.model), days = mine.filter((r) => r.day);
  return (
    <Section id="speed" title="Speed" sub="A try is one AI model working on one answer or paper, with every step it takes. Typical is the middle one. The slow end is the time 95 of 100 beat. Failed and stopped tries are counted, but left out of the times.">
      <FilterLinks label="Days" current={String(view.days)} items={DAYS.map(([k, label]) => ({ key: k, label, href: aiHref({ ...view, days: Number(k) }) }))} />
      <FilterLinks label="Which AI work" current={view.part} items={[
        { key: "chat", label: "Chat", href: aiHref({ ...view, part: "chat", model: null }) },
        { key: "paper", label: "Paper reader", href: aiHref({ ...view, part: "paper", model: null }) }]} />
      {speed.state === "error" ? <ErrorState title="Speed didn't load" body="Reload the page to try again." />
        : speed.state === "missing" ? <NotOnYet what="The speed report" />
        : !all ? <EmptyState icon="clock" title="No AI tries in these days" body="Times show up here after the AI is used." />
        : (
          <>
            {view.part === "chat" && (times.state === "error" ? <ErrorState title="Answer times didn't load" body="Reload the page to try again." /> : <WhereTheTimeGoes t={times.rows[0] ?? null} />)}
            <h3>By AI model</h3>
            <p className="text-[14px] text-muted">{view.part === "chat"
              ? "A try can go back to the AI several times when it looks things up. When one AI model fails, the next one tries."
              : "The log doesn't say which paper a try was for. Show flyers and photo looks are counted here too."}</p>
            <DataTable caption="Speed by AI model" head={["AI model", ...HEAD[view.part]]}>
              <Row name={<strong>All models</strong>} r={all} />
              {models.map((r) => <Row key={r.model} r={r} name={<Link data-no-translate href={aiHref({ ...view, model: r.model }, "speed-days")} className="inline-flex min-h-11 items-center">{r.model}</Link>} />)}
            </DataTable>
            <h3 id="speed-days">By day</h3>
            <p className="flex flex-wrap items-center gap-x-3 text-[15px] text-muted">
              {view.model ? <><span data-no-translate className="font-semibold text-ink long-text">{view.model}</span> <Link href={aiHref({ ...view, model: null }, "speed-days")} className="inline-flex min-h-11 items-center">Show all models</Link></> : <span>All models. Tap a model above to see only its days.</span>}
              <span>Days run on UTC time.</span>
            </p>
            {days.length === 0 ? <p className="text-muted">No tries by this model in these days.</p> : (
              <DayTable part={view.part} caption="Speed by day, newest first" rows={days.slice(0, DAYS_SHOWN)} />
            )}
            {days.length > DAYS_SHOWN && (
              <details>
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal">Show the earlier days</summary>
                <div className="mt-2"><DayTable part={view.part} caption="Speed by day, earlier days" rows={days.slice(DAYS_SHOWN)} /></div>
              </details>
            )}
          </>
        )}
    </Section>
  );
}
