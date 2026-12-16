"use client";
import { useActionState, useState } from "react";
import { addPerson, type AddPersonState } from "@/lib/data/people";
import { Button, ButtonLink, Chip, Icon } from "@/components/ui";
import { roleLabel } from "./role-label";

const ROLES = ["owner", "co_owner", "breeder", "trainer", "rider", "agent", "manager", "vet", "farrier", "staff"];

export function AddPersonForm({ targetKind, target, back, what }: { targetKind: "horse" | "profile"; target: string; back: string; what: string }) {
  const [s, action, pending] = useActionState<AddPersonState, FormData>(addPerson, {});
  const [roles, setRoles] = useState<string[]>([]);
  const toggle = (r: string) => setRoles((v) => (v.includes(r) ? v.filter((x) => x !== r) : [...v, r]));

  if (s.saved || s.notOpen) {
    return (
      <div role="status" className="grid gap-3 rounded-[16px] border border-line bg-side p-5">
        <p className="font-semibold">{s.saved ? "Sent. They show on the page once approved." : "Adding people opens soon. Nothing was saved yet."}</p>
        <ButtonLink href={back} variant="secondary">Back to {what}</ButtonLink>
      </div>
    );
  }
  return (
    <form action={action} className="grid max-w-xl gap-5" noValidate>
      <input type="hidden" name="target_kind" value={targetKind} />
      <input type="hidden" name="target" value={target} />
      {roles.map((r) => <input key={r} type="hidden" name="roles" value={r} />)}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="name">Person or business name</label>
        <span id="name-hint" className="hint">For a business, use its name. People&rsquo;s phone numbers and emails are never shown.</span>
        <input id="name" name="name" className="input min-h-14 md:min-h-12" maxLength={120} required aria-describedby="name-hint" />
      </div>
      <fieldset className="grid gap-2">
        <legend className="label mb-1">Roles <span className="font-normal text-muted">pick all that fit</span></legend>
        <div className="flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <Chip key={r} selected={roles.includes(r)} onClick={() => toggle(r)}>
              {roles.includes(r) && <Icon name="check" size={18} />}{roleLabel(r)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Sending…" : "Add person"}</Button>
        <ButtonLink href={back} variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
