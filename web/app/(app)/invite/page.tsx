import type { Metadata } from "next";
import Link from "next/link";
import { supabaseServer, getMe } from "@/lib/supabase/server";
import { memberHandles } from "@/lib/data/handles";
import { InviteMaker } from "@/components/invite-maker";
import { Badge, EmptyState, Icon, PageHeader } from "@/components/ui";
import { revokeInvite } from "./actions";
import { formatPhone, isE164 } from "@/lib/auth/phone";

export const metadata: Metadata = { title: "Invite someone" };

type Inv = { id: string; email: string | null; label: string | null; channel: string; created_at: string; sent_at: string | null; opened_at: string | null; used_at: string | null; status: string };
type Counts = { made: number; sent: number; opened: number; joined: number };
type ChainLink = { depth: number; user_id: string; display_name: string; handle?: string | null };

const STATUS: Record<string, { label: string; tone: "neutral" | "ok" | "warn" | "danger" }> = {
  ok: { label: "Waiting", tone: "warn" }, used: { label: "Joined", tone: "ok" }, expired: { label: "Expired", tone: "neutral" },
  revoked: { label: "Turned off", tone: "neutral" }, unknown: { label: "UNKNOWN", tone: "neutral" },
};
const d = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null);

export default async function InvitePage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const [inv, cnt, chain] = await Promise.all([sb.rpc("my_invites"), sb.rpc("my_invite_counts"), sb.rpc("invite_chain")]);
  const phoneOn = process.env.PHONE_SIGNIN === "1";
  const invites = (inv.data ?? []) as Inv[];
  const c = ((cnt.data ?? []) as Counts[])[0] ?? { made: 0, sent: 0, opened: 0, joined: 0 };
  const upRaw = ((chain.data ?? []) as ChainLink[]).filter((l) => l.depth > 0).sort((a, b) => b.depth - a.depth);
  const hs = await memberHandles(upRaw.map((l) => l.user_id));
  const up = upRaw.map((l) => ({ ...l, handle: hs.get(l.user_id) ?? null }));

  return (
    <div className="mx-auto grid max-w-[880px] gap-8">
      <PageHeader title="Invite someone" sub={`HorseGPT is invite-only. Each link is for one ${phoneOn ? "cell number or email" : "email"} and works once. Riders under 18 can join too.`} />
      <InviteMaker phoneOn={phoneOn} />

      <section aria-labelledby="counts" className="grid gap-3">
        <h2 id="counts">Your invites so far</h2>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([["Made", c.made], ["Sent", c.sent], ["Opened", c.opened], ["Joined", c.joined]] as const).map(([k, v]) => (
            <div key={k} className="rounded-[14px] border border-line bg-card p-3.5"><dt className="text-[14.5px] text-muted">{k}</dt><dd className="text-[26px] font-bold tabular-nums">{v}</dd></div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="list" className="grid gap-3">
        <h2 id="list">Your invite links</h2>
        {inv.error ? <p role="alert" className="error-box">Your invites didn&rsquo;t load. Check your signal and reload the page.</p> :
          invites.length === 0 ? <EmptyState icon="invite" title="No invites yet" body={`Make your first invite link above. Each one works once, for the ${phoneOn ? "number or email" : "email"} you type.`} /> : (
          <ul className="grid gap-2">
            {invites.map((i) => {
              const st = STATUS[i.status] ?? STATUS.unknown;
              return (
                <li key={i.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-3.5 sm:flex sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="long-text text-[16.5px]">{i.email && isE164(i.email) ? formatPhone(i.email) : i.email ?? "UNKNOWN"}</h3>
                    {i.label && <p className="text-[15px] text-muted long-text">{i.label}</p>}
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14.5px] text-muted tabular-nums">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <span>Made {d(i.created_at)}</span>
                      {i.sent_at && <span>Sent {d(i.sent_at)} by {i.channel}</span>}
                      {i.opened_at && <span>Opened {d(i.opened_at)}</span>}
                      {i.used_at && <span>Joined {d(i.used_at)}</span>}
                    </p>
                  </div>
                  {i.status === "ok" && (
                    <form action={revokeInvite}><input type="hidden" name="id" value={i.id} />
                      <button className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-error bg-card px-4 font-semibold text-error hover:bg-error-soft">Turn off</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="chain" className="grid gap-3">
        <h2 id="chain">How you got here</h2>
        {chain.error ? <p role="alert" className="error-box">This didn&rsquo;t load. Reload the page to try again.</p> : up.length === 0 ? (
          <p className="text-muted">You joined from a setup invite{me?.isAdmin ? " as an admin" : ""}.</p>
        ) : (
          <ol className="grid gap-0 border-l-[3px] border-line pl-4">
            {up.map((l) => (
              <li key={l.user_id} className="flex min-h-12 items-center gap-2">
                <Icon name="user" size={18} className="text-muted" />
                {l.handle ? <Link href={`/members/${l.handle}`} className="font-semibold">{l.display_name}</Link> : <span className="font-semibold">{l.display_name}</span>}
                <span className="text-[14.5px] text-muted">{l.depth === 1 ? "invited you" : `${l.depth} steps up`}</span>
              </li>
            ))}
            <li className="flex min-h-12 items-center gap-2 font-semibold"><Icon name="check" size={18} className="text-teal" />You</li>
          </ol>
        )}
      </section>
    </div>
  );
}
