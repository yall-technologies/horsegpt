import type { Metadata } from "next";
import { auditLog, requireAdmin } from "../server/admin";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { DataTable, FilterLinks, td, when } from "./bits";

export const metadata: Metadata = { title: "Audit log (admin)" };

const ACTION: Record<string, string> = {
  report_hide: "Hid a reported item", report_no_action: "Left a reported item up", inviter_corrected: "Corrected an inviter",
  member_frozen: "Put an account on hold", member_banned: "Banned an account", member_restored: "Restored an account",
  invite_revoked: "Turned off an invite", data_request: "Data request", ticket_status: "Changed a support ticket",
  question_added: "Added a test question", question_retired: "Retired a test question", knowledge_removed: "Removed a knowledge source",
  // names the audit log uses (horsegpt.audit_log.action)
  "report.hide": "Hid a reported item", "report.no_action": "Left a reported item up", "inviter.correct": "Corrected an inviter",
  "member.freeze": "Put an account on hold", "member.ban": "Banned an account", "member.unfreeze": "Restored an account",
  "admin.insert": "Added an admin", "admin.update": "Changed an admin", "admin.delete": "Removed an admin",
  "refund.request": "Asked for a refund", "plan.update": "Changed a plan", "plan.feature": "Changed what a plan includes",
  "setting.update": "Changed a setting", "impersonation.start": "Opened a member's view", "impersonation.end": "Closed a member's view",
  "ai.question_blocked": "AI: blocked a takeover try", "ai.question_cleaned": "AI: took a private number out of a question",
  "ai.answer_cleaned": "AI: took a private number out of an answer", "ai.emergency": "AI: said call your vet first",
  "ai.advice_question": "AI: asked about a dose, law or money", "ai.tool_stopped": "AI: stopped from changing records",
};
const FILTERS = [["all", "Everything"], ["report", "Reports"], ["member", "Accounts"], ["inviter", "Invites"], ["data", "Data requests"], ["ai", "AI safety"]] as const;
const show = (v: unknown) => (v == null ? "—" : typeof v === "string" ? v : JSON.stringify(v));

export async function AuditLog({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  await requireAdmin();
  const { action: raw = "all" } = await searchParams;
  const action = FILTERS.some(([k]) => k === raw) ? raw : "all";
  const res = await auditLog(action === "all" ? null : action);
  return (
    <>
      <PageHeader title="Audit log" sub="Every admin action: who did it, to what, why, what it was before and after. Nobody can change or delete these rows." />
      <div className="mb-4"><FilterLinks label="Filter by action" current={action} items={FILTERS.map(([k, l]) => ({ key: k, label: l, href: k === "all" ? "/admin/audit" : `/admin/audit?action=${k}` }))} /></div>
      {res.partial && <p className="notice mb-4 text-[15px]">Showing report decisions and inviter corrections, which are logged today. Account holds, data requests and the rest join this list when the full audit log is switched on.</p>}
      {res.state === "error" ? <ErrorState title="The log didn't load" body="Reload the page to try again." />
        : res.rows.length === 0 ? <EmptyState icon="shield" title="No admin actions yet" body="Each decision an admin makes is written here." />
        : (
          <DataTable caption="Admin actions, newest first" head={["When", "Admin", "Action", "On", "Reason", "Before", "After"]}>
            {res.rows.map((r, i) => (
              <tr key={i}>
                <td className={`${td} tabular-nums whitespace-nowrap`}>{when(r.at)}</td>
                <td className={td}>{r.actor_name}</td>
                <td className={td}>{ACTION[r.action] ?? r.action}</td>
                <td className={`${td} long-text`}>{r.target_label ?? "—"}</td>
                <td className={`${td} long-text`}>{r.reason ?? "—"}</td>
                <td className={`${td} long-text`}>{show(r.before)}</td>
                <td className={`${td} long-text`}>{show(r.after)}</td>
              </tr>
            ))}
          </DataTable>
        )}
    </>
  );
}
