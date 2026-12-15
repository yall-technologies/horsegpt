import type { Metadata } from "next";
import { supabaseServer, getMe } from "@/lib/supabase/server";
import { InviteMaker } from "@/components/invite-maker";
import { EmptyState, ErrorBox } from "@/components/states";
import { revokeInvite } from "./actions";

export const metadata: Metadata = { title: "Invite" };

type Inv = { id: string; email: string | null; label: string | null; channel: string; created_at: string; sent_at: string | null; opened_at: string | null; used_at: string | null; status: string };
type Counts = { made: number; sent: number; opened: number; joined: number };
type Link = { depth: number; display_name: string; member_no: number };

const STATUS: Record<string, string> = { ok: "Waiting", used: "Joined", expired: "Expired", revoked: "Turned off", unknown: "UNKNOWN" };
const d = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");

export default async function InvitePage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const [inv, cnt, chain] = await Promise.all([sb.rpc("my_invites"), sb.rpc("my_invite_counts"), sb.rpc("invite_chain")]);
  const invites = (inv.data ?? []) as Inv[];
  const c = ((cnt.data ?? []) as Counts[])[0] ?? { made: 0, sent: 0, opened: 0, joined: 0 };
  const up = ((chain.data ?? []) as Link[]).filter((l) => l.depth > 0);

  return (
    <div className="grid gap-6">
      <h1>Invite someone</h1>
      <InviteMaker />

      <section aria-labelledby="counts" className="grid gap-2">
        <h2 id="counts">Your invites so far</h2>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {([["Made", c.made], ["Sent", c.sent], ["Opened", c.opened], ["Joined", c.joined]] as const).map(([k, v]) => (
            <div key={k} className="panel p-3"><dt className="text-muted text-sm">{k}</dt><dd className="text-2xl font-bold num">{v}</dd></div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="list" className="grid gap-2">
        <h2 id="list">Your invite links</h2>
        {inv.error ? <ErrorBox title="Your invites didn't load" body="Reload the page to try again." /> :
          invites.length === 0 ? <EmptyState title="No invites yet" body="Make your first invite link above. Each one works once, for the email you type." /> : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Your invite links</caption>
              <thead className="bg-sand"><tr>
                <th scope="col" className="p-2">Email</th><th scope="col" className="p-2">Status</th><th scope="col" className="p-2">Made</th>
                <th scope="col" className="p-2">Sent</th><th scope="col" className="p-2">Opened</th><th scope="col" className="p-2">Joined</th><th scope="col" className="p-2"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {invites.map((i) => (
                  <tr key={i.id} className="border-t border-line">
                    <td className="p-2 long-text">{i.email}{i.label && <span className="block text-muted">{i.label}</span>}</td>
                    <td className="p-2">{STATUS[i.status] ?? i.status}</td>
                    <td className="p-2 num">{d(i.created_at)}</td>
                    <td className="p-2 num">{i.sent_at ? `${d(i.sent_at)} (${i.channel})` : "—"}</td>
                    <td className="p-2 num">{d(i.opened_at)}</td>
                    <td className="p-2 num">{d(i.used_at)}</td>
                    <td className="p-2">{i.status === "ok" && (
                      <form action={revokeInvite}><input type="hidden" name="id" value={i.id} /><button className="btn btn-danger text-sm">Turn off</button></form>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="chain" className="grid gap-2">
        <h2 id="chain">Who invited you</h2>
        {up.length === 0 ? <p className="text-muted">You joined from a setup invite{me?.isAdmin ? " as an admin" : ""}.</p> : (
          <ol className="grid gap-1">
            {up.map((l) => <li key={l.member_no}><span className="num text-muted">{l.depth === 1 ? "Invited you" : `${l.depth} steps up`}:</span> {l.display_name} <span className="text-muted num">(member #{l.member_no})</span></li>)}
          </ol>
        )}
      </section>
    </div>
  );
}
