"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { HorseOptions } from "@/components/horses/horse-options";
import { MoreBox } from "@core/ui/more-box";
import { boxAmount, SaveForm } from "@features/money";
import { policySaveAction } from "../actions/policy-save-action";
import { BOXES } from "../config/cover-limits";
import type { FormChoices } from "../data/form-choices";
import { nameOf, type Policy } from "../domain/policy";
import { CoverFields } from "./cover-fields";
import { PaperReader } from "./paper-reader";

export type PolicyValues = Omit<Policy, "claims">;
type Props = { policy?: PolicyValues; barnId: string | null; choices: FormChoices };

function PolicyFields({ policy, barnId, choices }: Props) {
  const id = useId();
  const box = (name: string, label: string, value: string | null | undefined, max: number, type = "text") => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} type={type} maxLength={max} autoComplete="off" defaultValue={value ?? ""} /></Field>
  );
  const amount = (name: string, label: string, cents: number | null | undefined) => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} inputMode="decimal" autoComplete="off" defaultValue={boxAmount(cents)} /></Field>
  );
  const day = (name: string, label: string, value: string | null | undefined) => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} type="date" defaultValue={value ?? ""} /></Field>
  );
  const goneKind = policy && !choices.kinds.some((k) => k.key === policy.kind) ? policy.kind : null;
  // A page its owner closed can't be read, so it isn't in the list. It stays on the policy until the member picks something else.
  const closedAgent = policy?.agentPageId && !choices.agents.some((a) => a.id === policy.agentPageId) ? policy.agentPageId : null;
  return (
    <SaveForm action={policySaveAction} name={policy ? "Change this policy" : "Add a policy"} label={policy ? "Save changes" : "Add policy"}>
      {policy ? <input type="hidden" name="id" value={policy.id} /> : barnId && <input type="hidden" name="barn" value={barnId} />}
      {!policy && choices.reader && <PaperReader />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kind" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" defaultValue={policy?.kind}>
            {goneKind && <option value={goneKind}>{nameOf(choices.kinds, goneKind)}</option>}
            {choices.kinds.map((k) => <option key={k.key} value={k.key}>{k.name}</option>)}
          </Select>
        </Field>
        <Field label="Horse" htmlFor={`${id}-horse`}>
          <Select id={`${id}-horse`} name="horse" defaultValue={policy?.horseId ?? ""}><option value="">No one horse</option><HorseOptions horses={choices.horses} /></Select>
        </Field>
        {box("company", "Insurance company", policy?.company, BOXES.company)}
        {box("number", "Policy number", policy?.number, BOXES.number)}
        {box("claim_phone", "Claim phone", policy?.claimPhone, BOXES.phone, "tel")}
        <Field label="Hours to tell them" htmlFor={`${id}-hours`} hint={<><span>Look for &quot;notice&quot; in your policy. Left empty, we count</span> <span className="num">{choices.usualHours}</span> <span>hours.</span></>}>
          <TextInput id={`${id}-hours`} name="notice_hours" inputMode="numeric" autoComplete="off" defaultValue={policy?.noticeHours ?? ""} aria-describedby={`${id}-hours-hint`} />
        </Field>
        {day("starts", "Starts", policy?.starts)}
        {day("ends", "Ends", policy?.ends)}
        {amount("covers", "Covers up to ($)", policy?.coversCents)}
        {amount("deductible", "Deductible ($)", policy?.deductibleCents)}
        {amount("premium", "Premium ($)", policy?.premiumCents)}
        {box("agent", "Agent", policy?.agent, BOXES.agent)}
      </div>
      <CoverFields covers={choices.covers} has={policy?.covers ?? []} />
      <MoreBox title="Agent page, papers and notes" keep>
        <div className="grid gap-4">
          <Field label="Agent on HorseGPT" htmlFor={`${id}-agent-page`}>
            <Select id={`${id}-agent-page`} name="agent_page" defaultValue={policy?.agentPageId ?? ""}>
              <option value="">Not on the list</option>
              {closedAgent && <option value={closedAgent}>The agent you picked (page closed)</option>}
              {choices.agents.map((a) => <option key={a.id} value={a.id}>{a.place ? `${a.name}, ${a.place}` : a.name}</option>)}
            </Select>
          </Field>
          <Field label="The policy itself" htmlFor={`${id}-paper`} hint="Pick from the papers you've uploaded."><Select id={`${id}-paper`} name="paper" defaultValue={policy?.paperId ?? ""} aria-describedby={`${id}-paper-hint`}><option value="">None</option>{choices.papers.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field>
          <Field label="Notes" htmlFor={`${id}-notes`} hint="Never type a card or bank number."><TextArea id={`${id}-notes`} name="notes" maxLength={BOXES.notes} defaultValue={policy?.notes ?? ""} aria-describedby={`${id}-notes-hint`} /></Field>
        </div>
      </MoreBox>
      {choices.badge ? (
        <div>
          <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="show_insured" value="1" className="h-6 w-6 shrink-0" defaultChecked={policy ? policy.showInsured : choices.badgeStart} aria-describedby={`${id}-badge`} /><span>Show &quot;Insured&quot; on the horse&apos;s page</span></label>
          <p className="hint" id={`${id}-badge`}>Only for a horse you own, and only while the policy runs. The company and amounts never show.</p>
        </div>
      ) : policy?.showInsured && <input type="hidden" name="show_insured" value="1" />}
    </SaveForm>
  );
}

export function PolicySheet({ policy, barnId, choices, about }: Props & { about?: string }) {
  return (
    <Sheet label={policy ? <>Change<span className="sr-only" data-no-translate>: {about}</span></> : "Add a policy"} title={policy ? "Change this policy" : "Add a policy"} icon={policy ? "pencil" : "plus"} variant={policy ? "secondary" : "primary"}>
      <PolicyFields policy={policy} barnId={barnId} choices={choices} />
    </Sheet>
  );
}
