"use client";
import { useActionState, useId, useState } from "react";
import { shareAction } from "../actions/share-action";
import { stopShareAction } from "../actions/stop-share-action";
import { CopyField } from "@/components/barn/copy-field";
import { Field, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Badge, Button, cx } from "@core/ui";
import { healthWords, SHARE_ROLES, SHARE_ROLE_WORDS, type ShareRole } from "@/lib/barn-team";

export type LinkPreset = { health: boolean; hoof: boolean; edit: boolean };
const NONE: LinkPreset = { health: false, hoof: false, edit: false };

// Pick a role (vet, farrier, trainer, family): each role starts with its own default access, which the owner can
// still change before making the link. One link per person, works once. Starting choices come from the helper
// presets an admin edits (Admin Studio).
export function ShareForm({ animalId, page, horseName, presets }: { animalId: string; page: string; horseName: string; presets: Partial<Record<ShareRole, LinkPreset>> }) {
  const id = useId();
  const [role, setRole] = useState<ShareRole>("vet");
  const [r, action, pending] = useActionState(shareAction, null);
  const p = presets[role] ?? NONE;
  return (
    <form action={action} className="grid gap-4" data-testid="share-form">
      <input type="hidden" name="animal" value={animalId} />
      <input type="hidden" name="page" value={page} />
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who is it for?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SHARE_ROLES.map((x) => (
            <label key={x} className={cx("flex min-h-14 cursor-pointer items-center justify-center rounded-[14px] border px-3 text-[17px] font-semibold",
              role === x ? "border-teal bg-teal-soft" : "border-line bg-card")}>
              <input type="radio" name="role" value={x} checked={role === x} onChange={() => setRole(x)} className="sr-only" />
              {SHARE_ROLE_WORDS[x].label}
            </label>
          ))}
        </div>
        <p className="text-[15px] text-muted" data-testid="share-sees">{SHARE_ROLE_WORDS[role].sees}</p>
      </fieldset>
      <fieldset key={role} className="grid gap-1">
        <legend className="mb-1 font-semibold">What they can see about {horseName}</legend>
        <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="health" defaultChecked={p.health} className="h-5 w-5" />See vet and health records</label>
        <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="hoof" defaultChecked={p.health || p.hoof} className="h-5 w-5" />See farrier and hoof care records</label>
        <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="edit" defaultChecked={p.edit} className="h-5 w-5" />Add their own records (visit notes, shoeing, treatments)</label>
        <p className="text-[15px] text-muted">Money is never shared from here.</p>
      </fieldset>
      <Field label="Their email (optional)" htmlFor={`${id}-email`} hint="With an email, the link only works for that email. Leave it empty to get a one-time link you can text.">
        <TextInput id={`${id}-email`} name="email" type="email" autoComplete="off" maxLength={200} aria-describedby={`${id}-email-hint`} />
      </Field>
      <div><Button type="submit" variant="primary" icon="invite" disabled={pending} className="max-md:w-full">{pending ? "Making the link..." : `Make ${SHARE_ROLE_WORDS[role].label.toLowerCase()} link`}</Button></div>
      <Note r={r} />
      {r?.ok && r.link && <CopyField label={`${SHARE_ROLE_WORDS[role].label} link`} value={r.link} />}
    </form>
  );
}

export type ShareRowView = { kind: "share" | "link"; id: string; name: string; role: string; health: boolean; areas: string[]; edit: boolean; forEmail: boolean; expires: string | null };

export function ShareRow({ s, animalId, page }: { s: ShareRowView; animalId: string; page: string }) {
  const [r, action, pending] = useActionState(stopShareAction, null);
  const [ask, setAsk] = useState(false);
  const role = (s.role[0] ?? "").toUpperCase() + s.role.slice(1);
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4" data-testid={`share-row-${s.kind}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{s.kind === "share" ? s.name : `${role} link, not used yet`}</span>
        <Badge tone="teal">{role}</Badge>
      </div>
      <p className="text-[15px] text-muted">{healthWords(s.health, s.areas)}. {s.edit ? "Can add records." : "View only."}{s.kind === "link" ? ` ${s.forEmail ? "Only for the email you typed." : "Works for the first person who opens it."}${s.expires ? ` Ends ${new Date(s.expires).toLocaleDateString()}.` : ""}` : ""}</p>
      {r?.ok ? <Note r={r} /> : (
        <form action={action} className="flex flex-wrap gap-2">
          <input type="hidden" name="animal" value={animalId} /><input type="hidden" name="kind" value={s.kind} />
          <input type="hidden" name="id" value={s.id} /><input type="hidden" name="page" value={page} />
          {!ask ? <Button key="ask" size="sm" variant="danger" icon="trash" onClick={() => setAsk(true)}>{s.kind === "share" ? "Stop sharing" : "Turn off link"}</Button>
            : <Button key="do" size="sm" type="submit" variant="danger" disabled={pending}>{s.kind === "share" ? `Tap again to stop sharing with ${s.name}` : "Tap again to turn it off"}</Button>}
          <Note r={r} />
        </form>
      )}
    </li>
  );
}
