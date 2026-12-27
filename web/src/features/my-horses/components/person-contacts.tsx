"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { savePersonContact } from "../actions/save-person-contact";
import { TEXT } from "../config/limits";
import type { StoryState } from "../domain/milestone";
import type { PersonContact } from "../domain/person-contact";
import { callLink } from "../domain/tag-view";
import { Said } from "./said";

function One({ p }: { p: PersonContact }) {
  const [s, save, saving] = useActionState<StoryState, FormData>(savePersonContact, null);
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <p className="font-semibold long-text">{p.name}</p>
      {(p.phone || p.email) && <p className="flex flex-wrap gap-x-5">{p.phone && <a href={callLink(p.phone)} className="inline-flex min-h-12 items-center underline">Call {p.phone}</a>}{p.email && <a href={`mailto:${p.email}`} className="inline-flex min-h-12 items-center underline long-text">Email {p.email}</a>}</p>}
      <form action={save} onSubmit={keepTyped(save)} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <input type="hidden" name="tie" value={p.tie_id} />
        <div className="field"><label htmlFor={`phone-${p.tie_id}`}>Phone</label><input id={`phone-${p.tie_id}`} name="phone" type="tel" maxLength={TEXT.phone} defaultValue={p.phone ?? ""} autoComplete="off" className="input min-h-12" /></div>
        <div className="field"><label htmlFor={`email-${p.tie_id}`}>Email</label><input id={`email-${p.tie_id}`} name="email" inputMode="email" maxLength={TEXT.email} defaultValue={p.email ?? ""} autoComplete="off" className="input min-h-12" /></div>
        <Button type="submit" disabled={saving} aria-label={`Save how to reach ${p.name}`}>{saving ? "Saving…" : "Save"}</Button>
      </form>
      <Said s={s} />
    </li>
  );
}

/** How to reach owners and others who have no account. Only the horse's owners and editors see this. */
export const PersonContacts = ({ people }: { people: PersonContact[] }) => <ul className="grid gap-3" data-testid="person-contacts">{people.map((p) => <One key={p.tie_id} p={p} />)}</ul>;
