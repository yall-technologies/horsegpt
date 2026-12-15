import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { AdminNav } from "@/components/admin-nav";
import { ConfirmButton } from "@/components/confirm-button";
import { EmptyState, ErrorBox } from "@/components/states";
import { REASON_LABEL } from "@/lib/safety";
import { resolveReport } from "./actions";

export const metadata: Metadata = { title: "Reports" };

type Row = { id: string; target_kind: string; target_label: string; target_href: string | null; target_hidden: boolean; reason: string;
  note: string | null; reporter_name: string; owner_name: string; created_at: string; same_target_open: number };
type Log = { acted_at: string; action: string; note: string | null; admin_name: string; target_kind: string; target_label: string; reason: string };

const KIND: Record<string, string> = { profile: "Page", animal: "Horse", member: "Member" };
const when = (s: string) => new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export default async function AdminReports() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const sb = await supabaseServer();
  const [{ data, error }, { data: logData }] = await Promise.all([
    sb.rpc("admin_reports", { p_status: "open" }),
    sb.rpc("admin_report_log", { p_limit: 100 }),
  ]);
  const rows = (data ?? []) as Row[];
  const log = (logData ?? []) as Log[];
  return (
    <div className="grid gap-6">
      <h1>Reports (admin)</h1>
      <AdminNav current="/admin/reports" />
      <section className="grid gap-3" aria-labelledby="open">
        <h2 id="open">Open reports</h2>
        {error ? <ErrorBox title="Reports didn't load" body="Reload the page to try again." /> :
          rows.length === 0 ? <EmptyState title="No open reports" body="When a member reports a page, a horse or a member, it shows up here." /> : (
          <ul className="grid gap-3">
            {rows.map((r) => (
              <li key={r.id} className="panel p-4 grid gap-2">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="tag">{KIND[r.target_kind] ?? r.target_kind}</span>
                  {r.target_href ? <Link href={r.target_href} className="font-semibold long-text inline-flex min-h-11 items-center">{r.target_label}</Link>
                    : <span className="font-semibold long-text">{r.target_label}</span>}
                  {r.target_hidden && <span className="tag">Already hidden</span>}
                  {r.same_target_open > 1 && <span className="tag num">{r.same_target_open} open reports on this</span>}
                </p>
                <p><span className="label">Reason: </span>{REASON_LABEL[r.reason] ?? r.reason}</p>
                {r.note && <p className="whitespace-pre-wrap long-text"><span className="label">Note: </span>{r.note}</p>}
                <p className="text-sm text-muted">Reported by {r.reporter_name} · owner {r.owner_name} · <span className="num">{when(r.created_at)}</span></p>
                <form action={resolveReport} className="grid gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <div className="field">
                    <label htmlFor={`note-${r.id}`}>Note for the log (optional)</label>
                    <input id={`note-${r.id}`} name="note" className="input" maxLength={500} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button name="action" value="no_action" className="btn btn-secondary">No action</button>
                    <HideButton kind={r.target_kind} />
                  </div>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="grid gap-3" aria-labelledby="log">
        <h2 id="log">What admins did</h2>
        {log.length === 0 ? <p className="text-muted">Nothing yet.</p> : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Report actions, newest first</caption>
              <thead className="bg-sand"><tr>{["When", "Admin", "Action", "Item", "Reason", "Note"].map((h) => <th key={h} scope="col" className="p-2">{h}</th>)}</tr></thead>
              <tbody>
                {log.map((l, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="p-2 num">{when(l.acted_at)}</td>
                    <td className="p-2">{l.admin_name}</td>
                    <td className="p-2">{l.action === "hide" ? "Hid it" : "No action"}</td>
                    <td className="p-2 long-text">{KIND[l.target_kind] ?? l.target_kind}: {l.target_label}</td>
                    <td className="p-2">{REASON_LABEL[l.reason] ?? l.reason}</td>
                    <td className="p-2 long-text">{l.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function HideButton({ kind }: { kind: string }) {
  return (
    <ConfirmButton name="action" value="hide"
      label={kind === "member" ? "Hide all their pages and horses" : "Hide item"}
      confirmLabel="Tap again to hide it from members" />
  );
}
