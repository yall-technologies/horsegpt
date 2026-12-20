import type { Metadata } from "next";
import { requireAdmin } from "../server/admin";
import { sportResultQueue } from "@/lib/data/sport-results";
import { PageHeader } from "@core/ui/page-header";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { ActionForm } from "@/components/community/action-form";
import { TextInput } from "@/components/community/bits";
import { SportResultSummary, uploadSports } from "@features/results-standings";
import { resultsRules } from "@features/results-standings/server";
import { TrustChip } from "@features/uploads-documents";
import { decideSportResultAction } from "../services/admin-sport-results-actions";

export const metadata: Metadata = { title: "Member results to review" };

const day = (s: string) => s.slice(0, 10);

// Admin: member-added results for sports with no published results, oldest first. Check the source, then approve or reject.
// Disputed rows come back here with the dispute reason. You can't review a result you added.
export async function AdminSportResultsPage() {
  const me = await requireAdmin();
  const [q, rules] = await Promise.all([sportResultQueue(), resultsRules()]);
  const sports = uploadSports(rules.list("upload_sports"));
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Member results to review"
        sub={`${sports.map((s) => s.label).join(", ")}. Open the source, then decide. Nothing counts until approved; nothing is deleted.`} />
      {q.state === "missing" ? <ErrorState title="This queue isn't switched on yet" body="The database change hasn't been applied." />
        : q.state === "error" ? <ErrorState title="The queue can't be read right now" body="Try again in a minute." />
        : !q.data.rows.length ? <EmptyState icon="check" title="Nothing waiting" body="New member results show up here." />
        : (
          <ul className="grid gap-3">
            {q.data.rows.map((r) => {
              const log = q.data.log.filter((l) => l.upload_id === r.id && l.action !== "submitted");
              return (
                <li key={r.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-[1fr_340px] md:p-5">
                  <div className="grid gap-2">
                    <SportResultSummary r={r} sports={sports} showSport trust={<TrustChip level={r.trust_level} />} />
                    <p className="text-[14px] text-muted">Added {day(r.created_at)}{r.appealed_at ? ` · appealed ${day(r.appealed_at)}` : ""}</p>
                    {log.length > 0 && (
                      <ul className="grid gap-1 text-[15px]">
                        {log.map((l, i) => (
                          <li key={i}>{day(l.created_at)} {l.action}: {l.note}
                            {l.evidence_url && <> · <a href={l.evidence_url} target="_blank" rel="noopener noreferrer nofollow">proof</a></>}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {r.submitted_by === me.userId ? <p className="text-muted">You added this one, so another admin reviews it.</p> : (
                    <ActionForm action={decideSportResultAction} submit="Approve" hidden={{ id: r.id, decision: "approved" }}>
                      <TextInput name="note" label="Note (optional)" maxLength={500} />
                    </ActionForm>
                  )}
                  {r.submitted_by !== me.userId && (
                    <div className="md:col-start-2">
                      <ActionForm action={decideSportResultAction} submit="Reject" variant="danger" hidden={{ id: r.id, decision: "rejected" }}>
                        <TextInput name="note" label="Why it's rejected (the member sees this)" maxLength={500} />
                      </ActionForm>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
