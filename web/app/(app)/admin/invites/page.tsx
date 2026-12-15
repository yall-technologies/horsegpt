import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { InviteMaker } from "@/components/invite-maker";
import { AdminNav } from "@/components/admin-nav";
import { EmptyState, ErrorBox } from "@/components/states";
import { revokeInvite } from "../../invite/actions";

export const metadata: Metadata = { title: "All invites" };

type Row = { id: string; code: string; email: string | null; label: string | null; channel: string; inviter_name: string; created_at: string; sent_at: string | null; opened_at: string | null; used_at: string | null; status: string };
const d = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");

export default async function AdminInvites({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const { q = "" } = await searchParams;
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("invite_list", { p_search: q || null });
  const rows = (data ?? []) as Row[];
  return (
    <div className="grid gap-6">
      <h1>All invites (admin)</h1>
      <AdminNav current="/admin/invites" />
      <section className="grid gap-2"><h2>Make an invite</h2><InviteMaker /></section>
      <section className="grid gap-3">
        <form role="search" className="flex flex-wrap gap-2 items-end">
          <div className="field flex-1 min-w-56">
            <label htmlFor="q">Search by email, note, code or inviter</label>
            <input id="q" name="q" defaultValue={q} className="input" maxLength={80} />
          </div>
          <button className="btn btn-secondary">Search invites</button>
          <a className="btn btn-secondary" href={`/admin/invites/export${q ? `?q=${encodeURIComponent(q)}` : ""}`}>Download spreadsheet (CSV)</a>
        </form>
        {error ? <ErrorBox title="Invites didn't load" body="Reload the page to try again." /> :
          rows.length === 0 ? <EmptyState title={q ? "No invites match" : "No invites yet"} body={q ? "Try another search." : "Make the first invite link above."} /> : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">All invites, newest first ({rows.length})</caption>
              <thead className="bg-sand"><tr>
                {["Email", "Invited by", "Status", "Made", "Sent", "Opened", "Joined", ""].map((h, i) => <th key={i} scope="col" className="p-2">{h || <span className="sr-only">Actions</span>}</th>)}
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="p-2 long-text">{r.email ?? "UNKNOWN"}{r.label && <span className="block text-muted">{r.label}</span>}</td>
                    <td className="p-2">{r.inviter_name}</td>
                    <td className="p-2">{r.status}</td>
                    <td className="p-2 num">{d(r.created_at)}</td>
                    <td className="p-2 num">{r.sent_at ? `${d(r.sent_at)} (${r.channel})` : "—"}</td>
                    <td className="p-2 num">{d(r.opened_at)}</td>
                    <td className="p-2 num">{d(r.used_at)}</td>
                    <td className="p-2">{r.status === "ok" && <form action={revokeInvite}><input type="hidden" name="id" value={r.id} /><button className="btn btn-danger text-sm">Turn off</button></form>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-sm text-muted num">{rows.length} shown (up to 5,000).</p>
      </section>
    </div>
  );
}
