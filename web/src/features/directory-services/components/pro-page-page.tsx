import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { myListablePages } from "@/lib/data/directory";
import { answerFix } from "../actions/answer-fix";
import { saveGoal } from "../actions/save-goal";
import { saveReplies } from "../actions/save-replies";
import { bizPage } from "../data/pages";
import { bizSwitches } from "../data/switches";
import { bizTerms } from "../data/terms";
import { FIXES, labelOf } from "../domain/words";
import { BizForm } from "./biz-form";
import { EditBasics } from "./edit-basics";
import { EditLists } from "./edit-lists";
import { AreaField, TextField } from "./fields";
import { Part, Quiet, Row } from "./frame";
import { needBusiness, ProFrame } from "./pro-frame";

const [GOAL_MAX, REPLIES_MAX] = [200, 4000];
const JUMP = [["basics", "About"], ["contact", "Contact"], ["hours", "Hours"], ["services", "Prices"], ["photos", "Photos"], ["papers", "Licenses"]] as const;
/** Everything on my business page, changed in one place. */
export async function ProPagePage({ params }: { params: Promise<{ id: string }> }) {
  const b = await needBusiness((await params).id), [p, terms, on, listable] = await Promise.all([bizPage(b.id), bizTerms(), bizSwitches(), myListablePages()]);
  if (!p) return <ProFrame b={b} tab="page"><Quiet>Your page didn&rsquo;t load. Reload to try again.</Quiet></ProFrame>;
  const fixes = p.edits ?? [];
  return (
    <ProFrame b={b} tab="page" action={<ButtonLink href={`/profiles/${b.slug}`} size="sm">See it as visitors do</ButtonLink>}>
      <nav aria-label="Parts of my page" className="flex flex-wrap gap-x-4">{JUMP.map(([k, l]) => <a key={k} href={`#${k}`} className="inline-flex min-h-12 items-center font-semibold">{l}</a>)}</nav>
      {fixes.length > 0 && <Part id="fixes" title="Suggested fixes" sub="Members told us something looks wrong."><ul className="grid gap-2">{fixes.map((e) => <Row key={e.id}><p className="long-text"><strong>{labelOf(FIXES, e.field)}:</strong> {e.said}</p>{e.note && <p className="text-muted long-text">{e.note}</p>}<div className="flex flex-wrap gap-2"><BizForm action={answerFix} submit="Use it" hidden={{ id: e.id, use: "yes" }} size="sm" after="done" /><BizForm action={answerFix} submit="No, it's right as it is" hidden={{ id: e.id, use: "no" }} variant="ghost" size="sm" after="done" /></div></Row>)}</ul></Part>}
      <EditBasics p={p} kind={b.service_kind} listing={listable.rows.find((x) => x.id === b.id) ?? null} terms={terms} />
      <EditLists p={p} kind={b.service_kind} terms={terms} on={{ days: on.travelDays, deals: on.deals }} />
      <Part id="answers" title="Saved answers" sub="One on each line. They show as buttons when you send a quote."><BizForm action={saveReplies} submit="Save answers" hidden={{ page: b.id }}><AreaField label="Answers" optional name="replies" maxLength={REPLIES_MAX} defaultValue={p.replies?.join("\n")} placeholder="I'm in your area every other Tuesday." /></BizForm></Part>
      <Part id="goal" title="My goal" sub="Only you see it. It counts the jobs you finish from the day you save it."><BizForm action={saveGoal} submit="Save goal" hidden={{ page: b.id }}><div className="grid gap-3 sm:grid-cols-[1fr_10rem]"><TextField label="Goal" optional name="goal" maxLength={GOAL_MAX} defaultValue={p.goal ?? ""} placeholder="40 jobs by June" /><TextField label="How many jobs" optional name="goal_count" inputMode="numeric" defaultValue={p.goal_count ?? ""} /></div></BizForm></Part>
      <p className="text-[15px]">Your name, picture and story are on <Link href={`/profiles/${b.slug}/edit`}>your page&rsquo;s own settings</Link>. Bookable times are in <Link href="/book/manage">Take bookings</Link>.</p>
    </ProFrame>
  );
}
