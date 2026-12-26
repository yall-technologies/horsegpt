import Link from "next/link";
import type { ReactNode } from "react";
import { SERVICE_KINDS, SERVICE_LABEL } from "@/components/directory/kinds";
import { LoadFailed } from "@/components/social/states";
import { addSponsor } from "../actions/add-sponsor";
import { staffList } from "../data/people";
import { bizSwitches } from "../data/switches";
import { bizTerms } from "../data/terms";
import { dayText, FIXES, FLAG_REASONS, labelOf } from "../domain/words";
import { BizForm } from "./biz-form";
import { PickField, StateField, TextField } from "./fields";
import { BizFrame, Fold, Part, Quiet, Row } from "./frame";
import { StaffDecide } from "./staff-decide";
import { StaffWords } from "./staff-words";

const Page = ({ slug, name }: { slug: string; name: string }) => <Link href={`/profiles/${slug}`} className="font-semibold long-text">{name}</Link>;
const List = ({ none, children }: { none: string; children: ReactNode[] }) => (children.length ? <ul className="grid gap-2">{children}</ul> : <Quiet>{none}</Quiet>);
const BACK = { href: "/admin/directory", label: "Business directory" };

/** What the directory needs a person to look at, and the lists staff keep. Every answer is logged with its reason.
 * The route asks who is looking (requireAdmin) before this runs, and the database checks again. */
export async function StaffPage() {
  const [list, terms, on] = await Promise.all([staffList(), bizTerms(), bizSwitches()]);
  const w = list.rows[0];
  if (!w) return <BizFrame title="Waiting for staff" back={BACK}><LoadFailed what="the list" href="/admin/directory/waiting" /></BizFrame>;
  return (
    <BizFrame title="Waiting for staff" back={BACK} wide>
      <Part id="flags" title={`Reported reviews (${w.flags.length})`}><List none="No reported reviews.">{w.flags.map((f) => <Row key={f.id}><p><Page slug={f.slug} name={f.page} /> · {f.stars} {f.stars === 1 ? "star" : "stars"} · {labelOf(FLAG_REASONS, f.reason)}</p>{f.body && <p className="whitespace-pre-wrap long-text">&ldquo;{f.body}&rdquo;</p>}{f.note && <p className="text-muted long-text">Report: {f.note}</p>}<StaffDecide kind="flag" id={f.id} yes="Hide the review" no="Keep it" about={f.page} /></Row>)}</List></Part>
      <Part id="fixes" title={`Fixes for pages nobody runs (${w.fixes.length})`}><List none="No fixes waiting.">{w.fixes.map((e) => <Row key={e.id}><p className="long-text"><Page slug={e.slug} name={e.page} /> · <strong>{labelOf(FIXES, e.field)}:</strong> {e.said}</p>{e.note && <p className="text-muted long-text">{e.note}</p>}<StaffDecide kind="fix" id={e.id} yes="Use it" no="Leave it" about={e.page} /></Row>)}</List></Part>
      <Part id="papers" title={`Licenses to check (${w.papers.length})`} sub="Look the number up with whoever gave it before you say yes."><List none="No licenses waiting.">{w.papers.map((c) => <Row key={c.id}><p className="long-text"><Page slug={c.slug} name={c.page} /> · {c.name}{c.issuer && `, ${c.issuer}`} · <span className="num">{c.number}</span>{c.runs_out && ` · runs out ${dayText(c.runs_out)}`}</p><StaffDecide kind="paper" id={c.id} yes="It checks out" no="Couldn't confirm" about={c.page} /></Row>)}</List></Part>
      <Part id="words" title={`New words (${w.words.length})`}><List none="No new words.">{w.words.map((t) => <Row key={t.id}><p className="long-text"><strong>{t.label}</strong> for {t.list.replace("_", " ")}</p><StaffDecide kind="word" id={t.id} yes="Add it for everybody" no="No" about={t.label} /></Row>)}</List></Part>
      <Part id="lists" title="Word lists"><StaffWords terms={terms} /></Part>
      <Part id="sponsors" title="Sponsored businesses" sub={on.sponsored ? "They show above matching searches, marked Sponsored." : "Switched off (directory_sponsored in Admin, Switches). Nobody sees these yet."}>
        <List none="None running.">{w.sponsors.map((s) => <Row key={s.id}><p className="long-text"><Page slug={s.slug} name={s.page} /> · {s.fits ? SERVICE_LABEL[s.fits] : "Every kind"} · {s.state ?? "Every state"} · through {dayText(s.ends_on)}</p><StaffDecide kind="sponsor" id={s.id} no="End it" about={s.page} /></Row>)}</List>
        <Fold title="Add a sponsor"><BizForm action={addSponsor} submit="Add sponsor" after="clear"><TextField label="Page link" name="slug" required placeholder="/profiles/double-m-stables" /><div className="grid gap-3 sm:grid-cols-2"><PickField label="Kind" name="fits" options={SERVICE_KINDS} any="Every kind" /><StateField any="Every state" /><TextField label="Last day" name="until" type="date" required /><TextField label="Why" name="reason" required minLength={3} maxLength={300} /></div></BizForm></Fold>
      </Part>
    </BizFrame>
  );
}
