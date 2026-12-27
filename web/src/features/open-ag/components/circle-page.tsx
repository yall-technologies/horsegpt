import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportMember } from "@/components/community/safety";
import { BackLink } from "@/components/entities/bits";
import { ActionForm } from "@/components/community/action-form";
import { Day } from "@/components/land/day-words";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { SureForm } from "@core/ui/sure-form";
import { changeCircle } from "../actions/change-circle";
import { leaveCircle } from "../actions/leave-circle";
import { removeShare } from "../actions/remove-share";
import { loadCircle, type OneCircle } from "../services/load-circle";
import { CARD, LINK, NotLoaded, PAGE, Switched } from "./bits";
import { ShareForm } from "./share-form";

export const circleMetadata: Metadata = { title: "Open Ag circle" };

function SharedRow({ s, one }: { s: OneCircle["shared"][number]; one: OneCircle }) {
  const mine = s.owner_id === one.me;
  return (
    <li className={CARD}>
      <p className="text-[17px] font-semibold long-text">{s.title}</p>
      {s.body && <p className="whitespace-pre-line long-text">{s.body}</p>}
      {s.url && <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className={LINK}>{s.url}</a>}
      <p className="text-[15px] text-muted"><span>Shared by</span> <span className="long-text">{one.nameOf.get(s.owner_id) ?? "Someone who left"}</span> · <Day on={s.day} today={one.today} /></p>
      {(mine || one.runs) && <SureForm action={removeShare} hidden={{ id: s.id }} label="Remove" sure="Tap again to remove" />}
      {!mine && <ReportMember userId={s.owner_id} what="what they shared" back="/knowledge/open-ag" />}
    </li>
  );
}
const Code = ({ one }: { one: OneCircle }) => (
  <section className="grid gap-2" aria-labelledby="code"><h2 id="code">Ask someone in</h2>
    <p>Give them this code. Anyone who has it can join and read everything here.</p>
    <p className="select-all text-[26px] font-semibold tracking-[0.15em]" translate="no">{one.c.connection_code}</p>
    {one.runs && <ActionForm action={changeCircle} submit="Get a new code" variant="secondary" hidden={{ id: one.c.id, what: "new_code" }} />}
  </section>
);
const People = ({ one }: { one: OneCircle }) => (
  <MoreBox title="Who is in it" count={one.people.length}>
    <ul className="grid gap-3">{one.people.map((p) => (
      <li key={p.user_id} className="grid gap-1 border-b border-line pb-2 last:border-0">
        <p><span className="font-semibold long-text">{p.name}</span>{p.role === "owner" && <> · <span className="text-muted">Runs this circle</span></>}</p>
        {one.runs && p.user_id !== one.me && <SureForm action={leaveCircle} hidden={{ id: one.c.id, who: p.user_id }} label="Take them out" sure="Tap again to take them out" />}
      </li>
    ))}</ul>
    {one.runs && one.people.length > 1 && <p className="pt-2 text-[15px] text-muted">If you take someone out, get a new code too, so they can&apos;t come back with the old one.</p>}
  </MoreBox>
);
async function Body({ id }: { id: string }) {
  const one = await loadCircle(id);
  if (!one) notFound();
  return (
    <div className={PAGE}>
      <BackLink href="/knowledge/open-ag">Open Ag</BackLink>
      <PageHeader title={one.c.circle_name} sub={one.open ? "Only the people in this circle can see what's here." : "This circle is closed. You can still read it, but nobody can join or add to it."} />
      {one.failed && <NotLoaded />}
      <section className="grid gap-3" aria-labelledby="shared"><h2 id="shared">Shared here</h2>
        {one.open && <MoreBox title="Share something"><ShareForm circle={one.c.id} /></MoreBox>}
        {one.shared.length === 0 ? <p className="text-muted">Nothing shared yet.</p> : <ul className="grid gap-3" aria-label="Shared here">{one.shared.map((s) => <SharedRow key={s.id} s={s} one={one} />)}</ul>}
      </section>
      {one.open && <Code one={one} />}
      <People one={one} />
      {one.runs ? one.open && <SureForm action={changeCircle} hidden={{ id: one.c.id, what: "close" }} label="Close this circle" sure="Tap again to close it for good" /> : <SureForm action={leaveCircle} hidden={{ id: one.c.id }} label="Leave this circle" sure="Tap again to leave" />}
    </div>
  );
}
export async function CirclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Switched>{() => <Body id={id} />}</Switched>;
}
