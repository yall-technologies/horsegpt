import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMember, inviteChain, invitesMadeBy, memberNames, reportsAbout, reportsBy, requireAdmin } from "../server/admin";
import { REASON_LABEL } from "@features/trust-safety";
import { ButtonLink, Card, ErrorState, PageHeader } from "@core/ui";
import { Section, StatusBadge, day } from "./bits";
import { MemberInvoices } from "./member-invoices";
import { MemberNotes } from "./member-notes";
import { MemberShares } from "./member-shares";
import { MemberPayments } from "./member-payments";
import { ReasonForm } from "./reason-form";
import { correctInviterAction } from "../services/correct-inviter-action";
import { memberStatusAction } from "../services/member-status-action";

const BARE_20 = 20;
export const metadata: Metadata = { title: "Member (admin)" };
const KIND: Record<string, string> = { profile: "Page", animal: "Horse", member: "Member" };

export async function AdminMember({ params }: { params: Promise<{ no: string }> }) {
  await requireAdmin();
  const { no } = await params;
  if (!/^\d{1,12}$/.test(no)) notFound();
  const m = await getMember(Number(no));
  if (m.state === "error") return <ErrorState title="This member didn't load" body="Reload the page to try again." />;
  const a = m.account;
  if (!a) notFound();
  const [chain, invites, about, by] = await Promise.all([inviteChain(a.user_id), invitesMadeBy(a.user_id), reportsAbout(a.user_id), reportsBy(a.user_id)]);
  const names = await memberNames(invites.rows.map((i) => i.used_by));
  const used = invites.rows.filter((i) => i.used_at).length;
  return (
    <>
      <p className="mb-2"><Link href="/admin/members" className="inline-flex min-h-11 items-center">Back to members</Link></p>
      <PageHeader title={`${a.first_name} ${a.last_name}`} sub={<span className="tabular-nums">Member #{a.member_no} · joined {day(a.created_at)}</span>}>
        <div className="mt-2"><StatusBadge status={a.status} /></div>
        <div className="mt-3 flex flex-wrap gap-2">
          <ButtonLink href={`/admin/view-as?member=${a.member_no}`} variant="secondary" size="sm">Look at this account</ButtonLink>
          <ButtonLink href={`/admin/support?q=${encodeURIComponent(`${a.first_name} ${a.last_name}`)}`} variant="secondary" size="sm">Their support tickets</ButtonLink>
        </div>
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          <Section id="about" title="About">
            <Card>
              <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-[15px]">
                <dt className="font-semibold">Lives in</dt><dd>{[a.city, a.residence_state].filter(Boolean).join(", ") || "Not given"}</dd>
                <dt className="font-semibold">Roles</dt><dd>{a.roles?.length ? a.roles.join(", ") : "Not given"}</dd>
                <dt className="font-semibold">Setup</dt><dd>{a.setup_done_at ? `Finished ${day(a.setup_done_at)}` : "Not finished"}</dd>
                <dt className="font-semibold">Member page</dt><dd><Link href={`/members/${a.member_no}`}>Open what members see</Link></dd>
              </dl>
            </Card>
          </Section>

          <Section id="chain" title="Invite chain" sub="Who invited them, back to the first member.">
            {chain.state === "error" ? <ErrorState title="The chain didn't load" body="Reload to try again." />
              : chain.rows.length <= 1 ? <p className="text-muted">Nobody invited this member (they joined at setup).</p>
              : (
                <ol className="grid gap-1">
                  {chain.rows.map((c) => (
                    <li key={c.depth} className="flex flex-wrap items-center gap-2 text-[15px]">
                      <span className="w-20 text-muted">{c.depth === 0 ? "This member" : c.depth === 1 ? "Invited by" : `${c.depth} up`}</span>
                      <Link href={`/admin/members/${c.member_no}`} className="inline-flex min-h-11 items-center">{c.display_name}</Link>
                      <span className="text-muted tabular-nums">#{c.member_no}</span>
                    </li>
                  ))}
                </ol>
              )}
          </Section>

          <Section id="invites" title="Invites they made" sub={invites.state === "ok" ? `${invites.rows.length} made · ${used} used to join` : undefined}>
            {invites.state === "error" ? <ErrorState title="Invites didn't load" body="Reload to try again." />
              : invites.rows.length === 0 ? <p className="text-muted">None yet.</p>
              : (
                <ul className="grid gap-2">
                  {invites.rows.slice(0, BARE_20).map((i) => {
                    const who = i.used_by ? names.get(i.used_by) : null;
                    return (
                      <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-line px-3 py-2 text-[15px]">
                        <span className="tabular-nums">{day(i.created_at)}</span>
                        {i.label && <span className="text-muted long-text">{i.label}</span>}
                        <span className="ml-auto">{i.used_at ? (who ? <>Joined: <Link href={`/admin/members/${who.member_no}`}>{who.name}</Link></> : "Joined")
                          : i.revoked_at ? "Turned off" : new Date(i.expires_at) < new Date() ? "Expired" : "Not used yet"}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
          </Section>

          <MemberNotes memberId={a.user_id} />

          <MemberInvoices memberId={a.user_id} />

          <MemberShares userId={a.user_id} status={a.status} />
          <MemberPayments userId={a.user_id} />

          <Section id="reports" title="Reports">
            <div className="grid gap-4 md:grid-cols-2">
              <ReportList title="About their pages, horses or profile" r={about} />
              <ReportList title="They sent" r={by} />
            </div>
          </Section>
        </div>

        <div className="grid content-start gap-5">
          <Card tone="cream" className="grid gap-3">
            <h2 className="text-[17px]">{a.status === "active" ? "Put the account on hold" : "Account status"}</h2>
            {a.status === "active" ? (
              <>
                <p className="text-[15px] text-muted">On hold: they can&rsquo;t sign in and see &ldquo;Your account is on hold. Email support@horsegpt.com.&rdquo; Any paid plan stops. Ban is for serious or repeated harm.</p>
                <ReasonForm action={memberStatusAction} hidden={{ user_id: a.user_id }} idPrefix="status"
                  reasonHint="5 to 500 letters. Saved with your name in the audit log."
                  buttons={[
                    { value: "frozen", label: "Put on hold", variant: "danger", confirm: "Tap again to put on hold" },
                    { value: "banned", label: "Ban", variant: "danger", confirm: "Tap again to ban" },
                  ]} />
              </>
            ) : (
              <>
                <p className="text-[15px] text-muted">This account is {a.status === "frozen" ? "on hold" : a.status}. Restoring lets them sign in again. Hidden pages stay hidden until you show them.</p>
                <ReasonForm action={memberStatusAction} hidden={{ user_id: a.user_id }} idPrefix="status"
                  buttons={[{ value: "active", label: "Restore account", variant: "primary" }]} />
              </>
            )}
          </Card>
          <Card className="grid gap-3">
            <h2 className="text-[17px]">Correct who invited them</h2>
            <p className="text-[15px] text-muted">Only when the invite chain is wrong. The old and new inviter and your reason are logged.</p>
            <ReasonForm action={correctInviterAction} hidden={{ user_id: a.user_id }} idPrefix="inviter"
              buttons={[{ value: "correct", label: "Save new inviter", confirm: "Tap again to save" }]}>
              <div className="field">
                <label htmlFor="new-inviter">New inviter&rsquo;s member number</label>
                <input id="new-inviter" name="new_inviter_no" className="input" inputMode="numeric" maxLength={13} placeholder="12" aria-describedby="new-inviter-hint" />
                <span id="new-inviter-hint" className="hint">Leave empty if nobody invited them.</span>
              </div>
            </ReasonForm>
          </Card>
        </div>
      </div>
    </>
  );
}

function ReportList({ title, r }: { title: string; r: Awaited<ReturnType<typeof reportsAbout>> }) {
  return (
    <div className="grid content-start gap-2">
      <h3>{title}</h3>
      {r.state === "error" ? <p className="text-error">Could not load.</p>
        : r.rows.length === 0 ? <p className="text-muted">None.</p>
        : (
          <ul className="grid gap-2">
            {r.rows.map((x) => (
              <li key={x.id} className="grid gap-1 rounded-[12px] border border-line px-3 py-2 text-[15px]">
                <span className="flex flex-wrap items-center gap-2"><StatusBadge status={x.status} /><span>{KIND[x.target_kind] ?? x.target_kind}: {REASON_LABEL[x.reason] ?? x.reason}</span></span>
                <span className="text-[14px] text-muted tabular-nums">{day(x.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
