import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "../server/admin";
import { getRun, runResults } from "../server/admin-quality";
import { Badge, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { FilterLinks, when } from "./bits";

const BARE_1000 = 1000;
export const metadata: Metadata = { title: "Answer test run (admin)" };
const PAGE = 50;
const VERDICT = { right: { tone: "ok", word: "Got right" }, handed_on: { tone: "teal", word: "Handed on" }, unproven: { tone: "warn", word: "Unproven" }, wrong: { tone: "danger", word: "Wrong" } } as const;

export async function AnswerTestRun({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string; page?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { show = "failed", page: pageRaw = "1" } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ run, state }, results] = await Promise.all([getRun(id), runResults(id)]);
  if (state === "error" || results.state === "error") return <ErrorState title="This run didn't load" body="Reload the page to try again." />;
  if (!run) notFound();
  const failed = results.rows.filter((r) => !r.passed);
  const noSource = results.rows.filter((r) => r.answer_test_questions?.expects_source && !r.cited);
  const list = show === "all" ? results.rows : show === "nosource" ? noSource : failed;
  const page = Math.max(1, Number(pageRaw) || 1);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const slice = list.slice((page - 1) * PAGE, page * PAGE);
  const href = (s: string, p = 1) => `/admin/answer-test/${id}?show=${s}${p > 1 ? `&page=${p}` : ""}`;
  return (
    <>
      <p className="mb-2"><Link href="/admin/answer-test" className="inline-flex min-h-11 items-center">Back to answer test</Link></p>
      <PageHeader title={`Run of ${when(run.started_at)}`}
        sub={<span className="tabular-nums">{run.finished_at ? `${run.passed ?? 0} of ${run.total ?? 0} passed` : "Still running"}{run.model ? ` · ${run.model}` : ""}</span>} />
      <div className="mb-4">
        <FilterLinks label="Which answers" current={show} items={[
          { key: "failed", label: `Failed (${failed.length})`, href: href("failed") },
          { key: "nosource", label: `Missing a source (${noSource.length})`, href: href("nosource") },
          { key: "all", label: `All (${results.rows.length})`, href: href("all") }]} />
      </div>
      {results.rows.length === 0 && run.total ? <EmptyState icon="check" title="Only the totals were saved for this run" body="The answers themselves were not sent in with it." />
        : list.length === 0 ? <EmptyState icon="check" title={show === "all" ? "No answers recorded" : "Nothing here"} body={show === "failed" ? "Every answer in this run passed." : undefined} />
        : (
          <ul className="grid gap-3">
            {slice.map((r) => (
              <li key={r.question_id}>
                <Card className="grid gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={r.verdict ? VERDICT[r.verdict].tone : r.passed ? "ok" : "danger"}>{r.verdict ? VERDICT[r.verdict].word : r.passed ? "Passed" : "Failed"}</Badge>
                    {r.answer_test_questions?.expects_source && <Badge tone={r.cited ? "teal" : "warn"}>{r.cited ? "Cited a source" : "No source"}</Badge>}
                    {r.ms != null && <span className="text-[14px] text-muted tabular-nums">{(r.ms / BARE_1000).toFixed(1)} s</span>}
                  </div>
                  <h2 className="text-[17px] long-text">{r.answer_test_questions?.question ?? `Question ${r.question_id}`}</h2>
                  <details>
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal">Show the answer</summary>
                    <p className="mt-1 whitespace-pre-wrap text-[15px] long-text">{r.answer ?? "No answer recorded."}</p>
                  </details>
                </Card>
              </li>
            ))}
          </ul>
        )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center gap-3">
          {page > 1 && <Link href={href(show, page - 1)} className="inline-flex min-h-12 items-center">Previous 50</Link>}
          <span className="text-muted tabular-nums">Page {page} of {pages}</span>
          {page < pages && <Link href={href(show, page + 1)} className="inline-flex min-h-12 items-center">Next 50</Link>}
        </nav>
      )}
    </>
  );
}
