import Link from "next/link";
import type { Metadata } from "next";
import { announceBarns, announcements } from "@/lib/data/groups";
import { audienceLabel } from "@/lib/groups-core";
import { isUuid, timeAgo } from "@/lib/social-core";
import { Badge, Card, EmptyState, PageHeader } from "@core/ui";
import { BlockButton } from "@features/trust-safety";
import { LoadFailed } from "@/components/social/states";
import { AnnounceForm } from "@/components/groups/forms";
import { ReadMark } from "@features/barn-manager";
import { BarnGate, barnOn } from "@features/barn-manager/server";
import { noticeReads, noticeSites, sitesOf } from "@features/barn-manager/server";
import { ReportButton } from "@/components/groups/report-button";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Barn announcements" };

// Barn announcements: the owner or a manager sends one notice to everyone, clients or staff on the barn.
// Everyone it's for reads it here and gets an in-app notice.
export default async function BarnAnnouncementsPage({ searchParams }: { searchParams: Promise<{ barn?: string }> }) {
  if (!(await barnOn())) return <BarnGate>{null}</BarnGate>;
  const sp = await searchParams;
  const barn = isUuid(sp.barn) ? sp.barn : null;
  const [barns, list] = await Promise.all([announceBarns(), announcements(barn)]);
  const mine = list.rows.filter((a) => a.mine).map((a) => a.id);
  const [reads, wheres, sites] = await Promise.all([noticeReads(mine), noticeSites(mine), sitesOf(barns.rows.map((b) => b.barn_id))]);
  const canSend = barns.rows.length > 0;
  const now = new Date();
  const barnName = barn ? (barns.rows.find((b) => b.barn_id === barn)?.name ?? list.rows[0]?.barn_name) : null;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <PageHeader title="Barn announcements" sub={canSend ? "Send one message to everyone on your barn, to clients only, or to staff only." : "Notices from the barns you're on."} />
      {canSend && (
        <Card className="grid gap-3">
          <h2 className="text-[18px]">New announcement</h2>
          <p className="text-[15px] text-muted">
            {barns.rows.length === 1
              ? `${need(barns.rows[0], "barns.rows[0]").name}: ${need(barns.rows[0], "barns.rows[0]").clients} ${need(barns.rows[0], "barns.rows[0]").clients === 1 ? "client" : "clients"}, ${need(barns.rows[0], "barns.rows[0]").staff} staff.`
              : "Pick the barn, then who it's for."}
          </p>
          <AnnounceForm sites={sites} barns={barns.rows} barn={barn ?? need(barns.rows[0], "barns.rows[0]").barn_id} />
        </Card>
      )}
      <ReadMark ids={list.rows.filter((a) => !a.mine).map((a) => a.id)} />
      <section aria-labelledby="list-h" className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="list-h" className="text-[18px]">{barnName ? `From ${barnName}` : "Announcements"}</h2>
          {barn && <Link href="/barn-announcements" className="inline-flex min-h-12 items-center font-semibold">Show all barns</Link>}
        </div>
        {list.state === "missing" ? (
          <EmptyState icon="farm" title="Barn announcements aren't switched on yet" body="Notices from your barns will show here. Nothing was lost." />
        ) : list.state === "error" ? (
          <LoadFailed what="the announcements" href="/barn-announcements" />
        ) : list.rows.length === 0 ? (
          <EmptyState icon="farm" title="No announcements yet"
            body={canSend ? "Send your first one above. It reaches everyone you pick on the barn." : "When a barn you're on sends a notice, it shows here."} />
        ) : (
          <ul className="grid gap-3">
            {list.rows.map((a) => (
              <li key={a.id}>
                <article className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[17px] long-text">{a.title}</h3>
                    <Badge tone={a.audience === "clients" ? "gold" : a.audience === "staff" ? "teal" : "neutral"}>{audienceLabel(a.audience)}</Badge>
                    {wheres[a.id] && <Badge>{wheres[a.id]}</Badge>}
                  </div>
                  <p className="text-[14.5px] text-muted">
                    {a.barn_name} · {a.mine ? "You" : a.sender_name} · <time dateTime={a.created_at}>{timeAgo(a.created_at, now)}</time>
                    {a.sent_count != null && ` · sent to ${a.sent_count} ${a.sent_count === 1 ? "person" : "people"}`}
                    {a.mine && ` · read by ${reads[a.id] ?? 0}`}
                  </p>
                  <p className="whitespace-pre-line text-[16.5px] leading-7 long-text">{a.body}</p>
                  {!a.mine && (
                    <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3">
                      <ReportButton kind="barn_announcement" id={a.id} what="this announcement" compact />
                      <BlockButton userId={a.sender_id} back="/barn-announcements" label="Block the sender" />
                    </div>
                  )}
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
