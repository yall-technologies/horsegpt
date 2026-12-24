import { EmptyState, ErrorState } from "@core/ui";
import { answerQuality } from "../server/admin-answers";
import { resolveAnswerReportAction } from "../services/resolve-answer-report-action";
import { DataTable, Section, td, when } from "./bits";
import { ReasonForm } from "./reason-form";

const DAYS = 30;

// Answers members said were wrong, with the question, so a person can check them. Above them, how the thumbs add up by model.
export async function ReportedAnswers() {
  const { reports, thumbs } = await answerQuality(DAYS);
  return (
    <Section id="reported" title="Reported answers" sub={reports.state === "ok" ? `${reports.rows.length} waiting. Members agreed to send each of these.` : undefined}>
      {thumbs.rows.length > 0 && (
        <DataTable caption={`Thumbs in the last ${DAYS} days`} head={["Model", "Kind of question", "Good", "Wrong"]}>
          {thumbs.rows.map((r) => (
            <tr key={`${r.job}|${r.model}`}>
              <td className={`${td} long-text`}>{r.model ?? "—"}</td><td className={td}>{r.job ?? "—"}</td>
              <td className={`${td} tabular-nums`}>{r.ups}</td><td className={`${td} tabular-nums`}>{r.downs}</td>
            </tr>
          ))}
        </DataTable>
      )}
      {reports.state !== "ok" ? <ErrorState title="Reported answers didn't load" body="Reload the page to try again." />
        : reports.rows.length === 0 ? <EmptyState icon="check" title="No reported answers" body="When a member says an answer is wrong and sends a copy, it shows here." />
        : (
          <ul className="grid gap-3">
            {reports.rows.map((r) => (
              <li key={r.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                <p className="text-[14px] text-muted">{r.reporter_name} · {when(r.created_at)}{r.model ? ` · ${r.model}` : ""}</p>
                <p className="font-semibold long-text">{r.question ?? "The question wasn't saved."}</p>
                <p className="max-h-60 overflow-y-auto whitespace-pre-wrap long-text" tabIndex={0} role="region" aria-label="The answer">{r.answer}</p>
                {r.note && <p className="long-text"><b>They said:</b> {r.note}</p>}
                <ReasonForm action={resolveAnswerReportAction} hidden={{ id: r.id }} reasonLabel="What you found" buttons={[
                  { value: "added_to_test", label: "Add to the weekly test", variant: "primary" }, { value: "fixed", label: "Mark fixed" }, { value: "no_action", label: "Answer was right" }]} />
              </li>
            ))}
          </ul>
        )}
    </Section>
  );
}
