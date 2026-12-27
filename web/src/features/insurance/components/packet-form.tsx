"use client";
import { useId } from "react";
import { Field, TextArea } from "@/components/care/fields";
import { longDate } from "@/lib/care-dates";
import { dollars, SaveForm } from "@features/money";
import { packetSaveAction } from "../actions/packet-save-action";
import { BOXES } from "../config/cover-limits";
import { PICK_KINDS, PICK_TITLES, type Pick } from "../domain/packet";

/** Every record the member could put in, to tick. Saving copies them as they read today. */
export function PacketForm({ claimId, picks, chosen, note }: { claimId: string; picks: Pick[]; chosen: string[]; note: string | null }) {
  const id = useId();
  return (
    <SaveForm action={packetSaveAction} name="What goes in the packet" label="Save packet">
      <input type="hidden" name="id" value={claimId} />
      {PICK_KINDS.map((kind) => {
        const list = picks.filter((p) => p.kind === kind);
        return (
          <fieldset key={kind} className="min-w-0 rounded-[14px] border border-line bg-card px-4 py-2">
            <legend className="px-1 font-semibold">{PICK_TITLES[kind]}</legend>
            {list.length === 0 ? <p className="py-2 text-muted">Nothing here to add.</p> : list.map((p) => (
              <label key={p.ref} className="flex min-h-12 items-center gap-3 border-t border-line py-2 first-of-type:border-t-0">
                <input type="checkbox" name="pick" value={`${kind}:${p.ref}`} defaultChecked={chosen.includes(`${kind}:${p.ref}`)} className="h-6 w-6 shrink-0" />
                <span className="long-text min-w-0" data-no-translate>{p.title}</span>
                <span className="num ml-auto shrink-0 text-right text-[14.5px] text-muted">{p.amountCents !== null && <span className="block">{dollars(p.amountCents)}</span>}{p.day && longDate(p.day)}</span>
              </label>
            ))}
          </fieldset>
        );
      })}
      <Field label="Note to the insurer" htmlFor={`${id}-note`}><TextArea id={`${id}-note`} name="note" maxLength={BOXES.packetNote} defaultValue={note ?? ""} /></Field>
    </SaveForm>
  );
}
