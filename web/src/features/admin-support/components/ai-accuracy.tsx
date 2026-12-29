import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Button, EmptyState, ErrorState } from "@core/ui";
import type { Loaded } from "@core/data/safe";
import { differences, pair, share, sorted, type Part, type TestRun } from "../domain/ai-monitor";
import { DataTable, NotOnYet, Section, day, num, td } from "./bits";
import { SaveTestRun } from "./save-test-run";

const PARTS: { kind: Part; title: string }[] = [{ kind: "chat", title: "Chat" }, { kind: "paper", title: "Paper reader" }];
const CODE_LETTERS = 8;
const WARN = {
  questions: "These two runs used different test questions, so the numbers can't be compared one to one.",
  pretend: "One of these runs used a pretend AI, so it doesn't show what a real AI does.",
  model: "These two runs used different AI models.",
} as const;
export type Picks = Partial<Record<`${Part}_${"before" | "after"}`, string>>;

const Wrong = ({ n }: { n: number | null }) => (n == null ? <>Not sorted</> : n > 0
  ? <span className="inline-flex items-center gap-1.5 rounded-[10px] border border-error-line bg-error-soft px-2.5 font-bold text-error"><span>{num(n)}</span> <span>wrong</span></span> : <>0</>);
const Kind = ({ run }: { run: TestRun }) => <Badge tone={run.real_ai ? "teal" : "warn"}>{run.real_ai ? "Real AI" : "Pretend AI"}</Badge>;
const Code = ({ run }: { run: TestRun }) => run.code_version == null ? <span>Not recorded</span> : <span data-no-translate>{run.code_version?.slice(0, CODE_LETTERS)}</span>;

function SideBySide({ before, after }: { before: TestRun | null; after: TestRun }) {
  const count = (pick: (r: TestRun) => number | null) => function Count(r: TestRun) {
    const pct = share(pick(r), r.total);
    return <><strong>{num(pick(r))}</strong>{pct != null && <span className="ml-2 text-muted">{pct}%</span>}</>;
  };
  const lines: [string, (r: TestRun) => ReactNode][] = [
    ["Got right", count((r) => r.right_count)], ["Handed on", count((r) => r.handed_on)], ["Unproven", count((r) => r.unproven)],
    ["Wrong", (r) => <Wrong n={r.wrong} />], ["Total", (r) => num(r.total)],
    ["AI model", (r) => <span data-no-translate>{r.model}</span>], ["Who answered", (r) => <Kind run={r} />],
    ["Test questions", (r) => <span data-no-translate>{r.test_set}</span>], ["Code version", (r) => <Code run={r} />], ["Date", (r) => <span>{day(r.started_at)}</span>],
  ];
  return (
    <div className="grid gap-2">
      {before && differences(before, after).map((d) => <p key={d} className="notice">{WARN[d]}</p>)}
      <table className="w-full table-fixed rounded-[16px] border border-line bg-card text-left text-[15px]">
        <caption className="sr-only">Before and after, side by side</caption>
        <thead className="text-[14px] text-muted"><tr><td className="px-3 py-2.5"><span className="sr-only">What</span></td><th scope="col" className="px-3 py-2.5 font-semibold">Before</th><th scope="col" className="px-3 py-2.5 font-semibold">After</th></tr></thead>
        <tbody>{lines.map(([name, show]) => (
          <tr key={name}>
            <th scope="row" className={`${td} font-semibold`}>{name}</th>
            <td className={`${td} long-text tabular-nums`}>{before ? show(before) : <span className="text-muted">No run</span>}</td>
            <td className={`${td} long-text tabular-nums`}>{show(after)}</td>
          </tr>
        ))}</tbody>
      </table>
      {!before && <p className="text-[15px] text-muted">There is no earlier run to put beside this one yet.</p>}
    </div>
  );
}

function PickRuns({ kind, runs, before, after, keep }: { kind: Part; runs: TestRun[]; before: TestRun | null; after: TestRun; keep: Record<string, string> }) {
  const pick = (end: "before" | "after", label: string, now: string | undefined) => (
    <div className="field min-w-0 flex-1 basis-56">
      <label htmlFor={`${kind}-${end}`}>{label}</label>
      <select id={`${kind}-${end}`} name={`${kind}_${end}`} className="input" defaultValue={now} data-no-translate>
        {runs.map((r) => <option key={r.id} value={r.id}>{`${day(r.started_at)}: ${r.model}, ${r.right_count}/${r.total}, ${r.test_set}`}</option>)}
      </select>
    </div>
  );
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal">Pick other runs</summary>
      <form action="/admin/ai#accuracy" className="mt-2 flex flex-wrap items-end gap-3">
        {Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        {pick("before", "Before", before?.id)}
        {pick("after", "After", after.id)}
        <Button type="submit">Show these</Button>
      </form>
    </details>
  );
}

/** Every saved test run sorted into right, handed on, unproven and wrong, with two of them side by side. */
export function AiAccuracy({ runs, picks, keep }: { runs: Loaded<TestRun>; picks: Picks; keep: Record<string, string> }) {
  return (
    <Section id="accuracy" title="Accuracy" sub="From saved test runs. Handed on means the AI said it doesn't know, or passed the question to a person. Unproven means nothing looked up backs the answer, so it isn't shown as a fact.">
      {runs.state === "error" ? <ErrorState title="Test runs didn't load" body="Reload the page to try again." />
        : runs.state === "missing" ? <NotOnYet what="Sorting test runs" />
        : (
          <>
            <div className="grid gap-6 lg:grid-cols-2">
              {PARTS.map(({ kind, title }) => {
                const { before, after } = pair(runs.rows, kind, { before: picks[`${kind}_before`], after: picks[`${kind}_after`] });
                const list = runs.rows.filter((r) => r.kind === kind && sorted(r));
                return (
                  <div key={kind} className="grid min-w-0 content-start gap-2">
                    <h3>{title}</h3>
                    {!after ? <EmptyState icon="check" title="No sorted test runs yet" body="Save one below after a test." />
                      : <><SideBySide before={before} after={after} />{list.length > 1 && <PickRuns kind={kind} runs={list} before={before} after={after} keep={keep} />}</>}
                  </div>
                );
              })}
            </div>
            {runs.rows.length > 0 && <>
              <h3>All test runs</h3>
              <DataTable caption="All test runs, newest first" head={["Date", "Part", "Wrong", "Got right", "Handed on", "Unproven", "Total", "AI model", "Who answered", "Code version"]}>
                {runs.rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className={`${td} font-normal`}><Link href={`/admin/answer-test/${r.id}`} className="inline-flex min-h-11 items-center whitespace-nowrap">{day(r.started_at)}</Link></th>
                    <td className={td}>{r.kind === "chat" ? "Chat" : "Paper reader"}</td>
                    {sorted(r) ? <><td className={`${td} whitespace-nowrap tabular-nums`}><Wrong n={r.wrong} /></td><td className={`${td} tabular-nums`}>{num(r.right_count)}</td><td className={`${td} tabular-nums`}>{num(r.handed_on)}</td><td className={`${td} tabular-nums`}>{num(r.unproven)}</td></>
                      : <td className={`${td} text-muted`} colSpan={4}><span className="tabular-nums">{num(r.passed)}</span> <span>passed, the rest not sorted</span></td>}
                    <td className={`${td} tabular-nums`}>{num(r.total)}</td>
                    <td className={`${td} min-w-32 long-text`}>{r.model ? <span data-no-translate>{r.model}</span> : <span>Not recorded</span>}</td>
                    <td className={td}><Kind run={r} /></td>
                    <td className={td}><Code run={r} /></td>
                  </tr>
                ))}
              </DataTable>
            </>}
            <details className="rounded-[12px] border border-line">
              <summary className="flex min-h-11 cursor-pointer items-center px-4 py-3 font-semibold">Save a test run</summary>
              <div className="p-4 pt-0"><SaveTestRun /></div>
            </details>
          </>
        )}
    </Section>
  );
}
