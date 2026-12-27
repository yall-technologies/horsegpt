"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { HorseOptions } from "@/components/horses/horse-options";
import { SaveForm, type HorseChoice } from "@features/money";
import { quoteSendAction } from "../actions/quote-send-action";
import { BOXES } from "../config/cover-limits";
import type { Choice } from "../domain/policy";
import { FACT_KEYS, FACTS, type Agent } from "../domain/quote";

function QuoteFields({ agents, kinds, horses }: { agents: Agent[]; kinds: Choice[]; horses: HorseChoice[] }) {
  const id = useId();
  return (
    <SaveForm action={quoteSendAction} name="Ask for a quote" label="Send request" busy="Sending...">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Agent" htmlFor={`${id}-agent`}><Select id={`${id}-agent`} name="agent_page">{agents.map((a) => <option key={a.id} value={a.id}>{a.place ? `${a.name}, ${a.place}` : a.name}</option>)}</Select></Field>
        <Field label="Kind" htmlFor={`${id}-kind`}><Select id={`${id}-kind`} name="kind">{kinds.map((k) => <option key={k.key} value={k.key}>{k.name}</option>)}</Select></Field>
        <Field label="Horse" htmlFor={`${id}-horse`}><Select id={`${id}-horse`} name="horse"><option value="">No one horse</option><HorseOptions horses={horses} /></Select></Field>
        <Field label="Cover you want ($)" htmlFor={`${id}-covers`}><TextInput id={`${id}-covers`} name="covers" inputMode="decimal" autoComplete="off" /></Field>
      </div>
      <fieldset className="min-w-0 rounded-[14px] border border-line px-4 py-2">
        <legend className="px-1 font-semibold">Horse facts to send</legend>
        <p className="hint">Only what you tick is sent.</p>
        <div className="flex flex-wrap gap-x-6">{FACT_KEYS.map((k) => <label key={k} className="flex min-h-12 items-center gap-3"><input type="checkbox" name="share" value={k} className="h-6 w-6 shrink-0" /><span>{FACTS[k]}</span></label>)}</div>
      </fieldset>
      <Field label="Anything else" htmlFor={`${id}-words`}><TextArea id={`${id}-words`} name="words" maxLength={BOXES.quote} /></Field>
      <Field label="How they can reach you" htmlFor={`${id}-reach`} hint="A phone number or email. The agent sees it."><TextInput id={`${id}-reach`} name="reach" required maxLength={BOXES.reach} aria-describedby={`${id}-reach-hint`} /></Field>
    </SaveForm>
  );
}
export function QuoteSheet(props: { agents: Agent[]; kinds: Choice[]; horses: HorseChoice[] }) {
  return <Sheet label="Ask for a quote" title="Ask for a quote"><QuoteFields {...props} /></Sheet>;
}
