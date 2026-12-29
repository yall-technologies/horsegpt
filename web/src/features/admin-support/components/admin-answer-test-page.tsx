import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { listQuestions, listRuns } from "../server/admin-quality";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { DataTable, FilterLinks, NotOnYet, Section, td, when } from "./bits";
import { ReportedAnswers } from "./reported-answers";
import { AddQuestion } from "./add-question";
import { addQuestionAction } from "../services/add-question-action";
import { questionActiveAction } from "../services/question-active-action";

export const metadata: Metadata = { title: "Answer test (admin)" };
const TOPIC: Record<string, string> = { pedigree: "Pedigree", barrel_rules: "Barrel racing rules", horse_care: "Horse care", results: "Results", app_help: "How to use HorseGPT", other: "Other" };

export async function AnswerTest({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const { q = "active" } = await searchParams;
  const [runs, questions] = await Promise.all([listRuns(), listQuestions()]);
  const active = questions.rows.filter((x) => x.active);
  const shown = q === "retired" ? questions.rows.filter((x) => !x.active) : active;
  return (
    <>
      <PageHeader title="Answer test" sub="Real horse questions run against the chat every week. A pass means the answer had what it should and cited a source when one was needed." />
      <ReportedAnswers />
      <Section id="runs" title="Runs" sub="Newest first. Open one to see each answer."
        action={<Link href="/admin/ai#accuracy" className="inline-flex min-h-11 items-center font-semibold">Compare runs, before and after</Link>}>
        {runs.state === "error" ? <ErrorState title="Runs didn't load" body="Reload the page to try again." />
          : runs.state === "missing" ? <NotOnYet what="The answer test" />
          : runs.rows.length === 0 ? <EmptyState icon="check" title="No runs yet" body="The weekly run (scripts/answer-test.mjs) records its results here." />
          : (
            <DataTable caption="Answer test runs, newest first" head={["Started", "Model", "Passed", "Score", "Notes"]}>
              {runs.rows.map((r) => {
                const pct = r.total ? Math.round(((r.passed ?? 0) / r.total) * 100) : null;
                return (
                  <tr key={r.id}>
                    <td className={`${td} tabular-nums`}><Link href={`/admin/answer-test/${r.id}`} className="inline-flex min-h-11 items-center font-semibold">{when(r.started_at)}</Link></td>
                    <td className={`${td} long-text`}><span data-no-translate>{r.model ?? "—"}</span>{!r.real_ai && <> <Badge tone="warn">Pretend AI</Badge></>}</td>
                    <td className={`${td} tabular-nums`}>{r.finished_at ? `${r.passed ?? 0} of ${r.total ?? 0}` : "Still running"}</td>
                    <td className={td}>{pct == null ? "—" : (
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-24 overflow-hidden rounded-full bg-soft" aria-hidden="true"><span className="block h-full bg-teal" style={{ width: `${pct}%` }} /></span>
                        <span className="tabular-nums">{pct}%</span>
                      </span>
                    )}</td>
                    <td className={`${td} long-text`}>{r.notes ?? "—"}</td>
                  </tr>
                );
              })}
            </DataTable>
          )}
      </Section>

      <Section id="questions" title="Questions" sub={questions.state === "ok" ? `${active.length} in the weekly run · ${questions.rows.length - active.length} retired` : undefined}>
        <Card tone="cream"><AddQuestion action={addQuestionAction} /></Card>
        <FilterLinks label="Which questions" current={q === "retired" ? "retired" : "active"} items={[
          { key: "active", label: "In the weekly run", href: "/admin/answer-test#questions" },
          { key: "retired", label: "Retired", href: "/admin/answer-test?q=retired#questions" }]} />
        {questions.state === "error" ? <ErrorState title="Questions didn't load" body="Reload the page to try again." />
          : questions.state === "missing" ? <NotOnYet what="The question list" />
          : shown.length === 0 ? <p className="text-muted">None.</p>
          : (
            <ul className="grid gap-2">
              {shown.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-line bg-card px-3 py-2">
                  <span className="min-w-0 flex-1 basis-64 long-text">{x.question}</span>
                  <span className="text-[14px] text-muted">{TOPIC[x.topic] ?? x.topic}{x.expects_source ? " · needs a source" : ""}</span>
                  <form action={questionActiveAction}>
                    <input type="hidden" name="id" value={x.id} /><input type="hidden" name="active" value={x.active ? "0" : "1"} />
                    <Button type="submit" size="sm" variant="ghost">{x.active ? "Retire" : "Put back"}<span className="sr-only">: {x.question}</span></Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
      </Section>
    </>
  );
}
