import { Field, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, dollarBox } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { markAgreement } from "../actions/mark-agreement";
import { removeCrewRow } from "../actions/remove";
import { saveAgreement } from "../actions/save-agreement";
import { AGREEMENT, FIELD, wordOf } from "../config/limits";
import type { Agreement } from "../services/rows";
import { AgreementFacts } from "./agreement-facts";
import { Part } from "./bits";
import { TapForm } from "./tap-form";

function AgreementForm({ crew, g, today, young }: { crew: string; g?: Agreement; today: string; young: boolean }) {
  return (
    <ActionForm action={saveAgreement} submit="Save agreement" hidden={{ crew_id: crew, ...(g ? { id: g.id } : {}) }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starts" htmlFor="g-from"><TextInput id="g-from" type="date" name="starts_on" required defaultValue={g?.starts_on ?? today} /></Field>
        <Field label="Ends" htmlFor="g-to"><TextInput id="g-to" type="date" name="ends_on" defaultValue={box(g?.ends_on)} /></Field>
        <Field label="Hours of work a week" htmlFor="g-hours"><TextInput id="g-hours" name="hours_week" inputMode="decimal" defaultValue={box(g?.hours_week)} /></Field>
        <Field label="Lessons a week" htmlFor="g-lessons"><TextInput id="g-lessons" name="lessons_week" inputMode="decimal" defaultValue={box(g?.lessons_week)} /></Field>
        <Field label="What one lesson is worth ($)" htmlFor="g-worth"><TextInput id="g-worth" name="lesson" inputMode="decimal" defaultValue={dollarBox(g?.lesson_cents)} /></Field>
        <Field label="Parent's name" htmlFor="g-parent" hint={young ? "They are under 18, so a parent signs." : "Only if they are under 18."}><TextInput id="g-parent" name="parent_name" maxLength={FIELD.name} autoComplete="off" defaultValue={box(g?.parent_name)} /></Field>
      </div>
      <Field label="What they do" htmlFor="g-duties"><TextArea id="g-duties" name="duties" required maxLength={FIELD.long} defaultValue={box(g?.duties)} /></Field>
      <Field label="What they get" htmlFor="g-gets" hint="Lessons, a stall, housing, show help."><TextArea id="g-gets" name="gets" maxLength={FIELD.long} defaultValue={box(g?.gets)} /></Field>
      <p className="text-[15px] text-muted">Lessons don&apos;t always count as pay. In many places a working student is owed the minimum wage. Have this checked first.</p>
    </ActionForm>
  );
}
function SignedOnPaper({ g, today }: { g: Agreement; today: string }) {
  return (
    <ActionForm action={markAgreement} submit="Write it down as signed" variant="secondary" hidden={{ id: g.id, to: "agreed" }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Who signed" htmlFor={`who-${g.id}`}><TextInput id={`who-${g.id}`} name="name" required maxLength={FIELD.name} autoComplete="off" /></Field>
        <Field label="Day they signed" htmlFor={`on-${g.id}`}><TextInput id={`on-${g.id}`} type="date" name="on" required defaultValue={today} /></Field>
      </div>
    </ActionForm>
  );
}
/** Working student agreements: write one, send it or have it signed on paper, and end it. */
export function AgreementsPart({ crew, list, today, young, member }: { crew: string; list: Agreement[]; today: string; young: boolean; member: boolean }) {
  const open = list.some((g) => g.status === "draft" || g.status === "sent");
  return (
    <Part id="agreements" title="Working student agreement">
      {list.map((g) => (
        <div key={`${g.id}-${g.status}`} className="grid gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
          <div><Badge tone={g.status === "agreed" ? "ok" : "neutral"}>{wordOf(AGREEMENT, g.status)}</Badge></div>
          <AgreementFacts g={g} />
          <div className="flex flex-wrap items-start gap-3">
            {g.status === "draft" && member && <TapForm action={markAgreement} hidden={{ id: g.id, to: "sent" }} label="Send it to them" variant="primary" />}
            {g.status === "sent" && <TapForm action={markAgreement} hidden={{ id: g.id, to: "draft" }} label="Take it back to change it" />}
            {g.status === "agreed" && <SureForm action={markAgreement} hidden={{ id: g.id, to: "ended" }} label="End this agreement" sure="Tap again to end it" />}
          </div>
          {g.status === "draft" && <MoreBox title="Change it"><div className="grid gap-4"><AgreementForm crew={crew} g={g} today={today} young={young} /><SureForm action={removeCrewRow} hidden={{ id: g.id, what: "agreement" }} label="Delete this agreement" sure="Tap again to delete it" /></div></MoreBox>}
          {(g.status === "draft" || g.status === "sent") && <MoreBox title="It was signed on paper"><SignedOnPaper g={g} today={today} /></MoreBox>}
        </div>
      ))}
      {!open && <MoreBox title="Write an agreement"><AgreementForm crew={crew} today={today} young={young} /></MoreBox>}
    </Part>
  );
}
