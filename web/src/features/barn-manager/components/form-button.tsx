"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Dialog, Note } from "@/components/riding/dialog";
import { Button, type ButtonSize, type ButtonVariant, type IconName } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { sendOrKeep } from "@features/barn-manager/offline/hooks/send-or-keep";
import { dropRow } from "../actions/drop-row";
import { saveForm } from "../actions/save-form";
import { FORMS, type FormKey } from "../domain/forms";
import type { FormSpec, Options, Values } from "../domain/spec";
import { canWait } from "../domain/waiting";
import { FormFields } from "./form-fields";

export type FormProps = {
  form: FormKey; barn: string; label: string; options?: Options; values?: Values;
  /** Ids saved with the form that nobody types: which horse, which repair. */
  carry?: Record<string, string>; name?: string; skip?: readonly string[]; canDrop?: boolean;
};
type Look = { variant?: ButtonVariant; size?: ButtonSize; icon?: IconName; className?: string; /** Which row it is for. A screen reader hears it after the words on the button. */ about?: string };
type Told = { ok: boolean; message: string };

function DropButton({ form, id, onDone }: { form: FormKey; id: string; onDone: (r: Told) => void }) {
  const [sure, setSure] = useState(false);
  const [busy, start] = useTransition();
  return (
    <Button variant="danger" icon="trash" disabled={busy} className="max-md:w-full"
      onClick={() => { if (!sure) { setSure(true); return; } start(async () => onDone(await dropRow(form, id))); }}>{sure ? "Tap again to remove it" : "Remove"}</Button>
  );
}

function FormBody({ form, barn, options = {}, values = {}, carry = {}, skip = [], canDrop, onDone }: Omit<FormProps, "label" | "name"> & { onDone: (r: Told) => void }) {
  const spec: FormSpec = FORMS[form];
  const id = typeof values.id === "string" ? values.id : null;
  // One number for this form on this phone, so a save that was sent twice counts once.
  const [ref, setRef] = useState(() => crypto.randomUUID());
  const [r, run, busy] = useActionState(async (last: Told | null, f: FormData): Promise<Told> => {
    if (!canWait(spec, Boolean(id))) return saveForm(last, f);
    const boxes = [...f.entries()].filter((b): b is [string, string] => typeof b[1] === "string");
    f.set("ref", ref);
    const done = await sendOrKeep({ ref, kind: "form", target: `form:${ref}`, label: spec.title, args: { boxes } }, () => saveForm(last, f));
    if (done.ok) setRef(crypto.randomUUID());
    return done;
  }, null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => { if (r?.ok) done.current(r); }, [r]);
  const withIds = spec.table && !id ? { barn_id: barn, ...carry } : carry;
  return (
    <form onSubmit={keepTyped(run)} className="grid gap-4">
      <input type="hidden" name="form" value={form} />
      {id && <input type="hidden" name="id" value={id} />}
      {Object.entries(withIds).map(([k, v]) => <input key={k} type="hidden" name={`with.${k}`} value={v} />)}
      <FormFields fields={spec.fields.filter((f) => !skip.includes(f.key))} values={values} options={options} barn={barn} />
      {skip.map((k) => <input key={k} type="hidden" name={k} value={String(values[k] ?? "")} />)}
      {r && !r.ok && <Note r={r} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy} className="max-md:w-full">{busy ? "Saving..." : spec.save ?? (id ? "Save changes" : "Save")}</Button>
        {id && spec.gone && canDrop !== false && <DropButton form={form} id={id} onDone={onDone} />}
      </div>
    </form>
  );
}

/** A button that opens one form in a sheet and says what happened after. */
export function FormButton({ label, name, variant, size = "sm", icon, className, about, ...form }: FormProps & Look) {
  const [open, setOpen] = useState(false);
  const [told, setTold] = useState<Told | null>(null);
  const spec: FormSpec = FORMS[form.form];
  return (
    <>
      <Button variant={variant} size={size} icon={icon} className={className} aria-label={about && `${label}: ${about}`} onClick={() => { setTold(null); setOpen(true); }}>{label}</Button>
      {told && <Note r={told} className="basis-full" />}
      <Dialog open={open} onClose={() => setOpen(false)} title={name ?? (form.values?.id && spec.change ? spec.change : spec.title)}>
        <FormBody {...form} onDone={(r) => { setTold(r); if (r.ok) setOpen(false); }} />
      </Dialog>
    </>
  );
}
