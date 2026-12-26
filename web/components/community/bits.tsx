"use client";
import { useActionState, useId, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import Image from "next/image";
import { supabaseBrowser } from "@core/supabase/client";
import { US_STATES } from "@core/config/states";
import { buttonClass, cx, Icon, type ButtonVariant } from "@core/ui";
import type { FormResult } from "@/app/(app)/community/actions";
import { withoutLocation } from "@core/photos/strip-location";

// Small shared pieces for the community forms: a form that shows its result, the submit button, fields, the photo picker.

type Action = (prev: FormResult, f: FormData) => Promise<FormResult>;

/** A form wired to a server action. Shows the result above the button (read out by screen readers). */
export function ActionForm({ action, children, className, label }: { action: Action; children: ReactNode; className?: string; label?: string }) {
  const [res, run] = useActionState<FormResult, FormData>(action, null);
  return (
    <form action={run} className={cx("grid gap-4", className)} aria-label={label} noValidate>
      {children}
      {res && (
        <p role={res.ok ? "status" : "alert"} className={res.ok ? "rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3" : "error-box"}>
          {res.message}
        </p>
      )}
    </form>
  );
}

export function Submit({ children, pendingText = "Saving…", variant = "primary", className, name, value }: {
  children: ReactNode; pendingText?: string; variant?: ButtonVariant; className?: string; name?: string; value?: string;
}) {
  const { pending, data } = useFormStatus();
  const mine = !name || data?.get(name) === value;
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-disabled={pending} className={buttonClass(variant, "md", cx("justify-self-start", className))}>
      {pending && mine ? pendingText : children}
    </button>
  );
}

export function Field({ label, hint, children, id }: { label: string; hint?: string; children: ReactNode; id: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
    </div>
  );
}

export function TextInput({ id, name, label, hint, ...rest }: { id?: string; name: string; label: string; hint?: string } & React.ComponentProps<"input">) {
  const auto = useId();
  const i = id ?? `${name}-${auto}`;
  return (
    <Field label={label} hint={hint} id={i}>
      <input id={i} name={name} className="input" aria-describedby={hint ? `${i}-hint` : undefined} {...rest} />
    </Field>
  );
}

export function TextArea({ name, label, hint, ...rest }: { name: string; label: string; hint?: string } & React.ComponentProps<"textarea">) {
  const auto = useId();
  const i = `${name}-${auto}`;
  return (
    <Field label={label} hint={hint} id={i}>
      <textarea id={i} name={name} className="input min-h-28" aria-describedby={hint ? `${i}-hint` : undefined} {...rest} />
    </Field>
  );
}

export function StateSelect({ defaultValue, label = "State", name = "state", any }: { defaultValue?: string | null; label?: string; name?: string; any?: string }) {
  const i = useId();
  return (
    <Field label={label} id={i}>
      <select id={i} name={name} className="input" defaultValue={defaultValue ?? ""}>
        <option value="">{any ?? "Pick a state (optional)"}</option>
        {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
      </select>
    </Field>
  );
}

export function Select({ name, label, options, defaultValue, any }: {
  name: string; label: string; options: readonly (readonly [string, string])[]; defaultValue?: string | null; any?: string;
}) {
  const i = useId();
  return (
    <Field label={label} id={i}>
      <select id={i} name={name} className="input" defaultValue={defaultValue ?? ""}>
        {any !== undefined && <option value="">{any}</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Field>
  );
}

export function Check({ name, value = "yes", label, defaultChecked, required }: { name: string; value?: string; label: ReactNode; defaultChecked?: boolean; required?: boolean }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} required={required} className="h-5 w-5 shrink-0 accent-[var(--color-teal)]" />
      <span>{label}</span>
    </label>
  );
}

/** Photo picker: uploads straight to the member's own folder in the private "photos" bucket, then sends the path. */
export function PhotoField({ userId, label = "Photo (optional)", current }: { userId: string; label?: string; current?: string | null }) {
  const i = useId();
  const [path, setPath] = useState("");
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setErr(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setErr("Use a JPG, PNG or WebP photo.");
    if (file.size > 5 * 1024 * 1024) return setErr("Photos can be up to 5 MB.");
    setBusy(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const p = `${userId}/community/${Date.now()}.${ext}`;
    const { error } = await supabaseBrowser().storage.from("photos").upload(p, await withoutLocation(file), { contentType: file.type, upsert: false });
    setBusy(false);
    if (error) return setErr("The photo didn't upload. Check your signal and try again.");
    setPath(p);
    setPreview(URL.createObjectURL(file));
  }
  return (
    <div className="field">
      <input type="hidden" name="photo_path" value={path} />
      <label htmlFor={i}>{label}</label>
      <div className="flex flex-wrap items-center gap-3">
        {preview ? <Image src={preview} alt="" width={96} height={72} unoptimized className="h-18 w-24 rounded-[12px] border border-line object-cover" />
          : <span aria-hidden="true" className="grid h-18 w-24 place-items-center rounded-[12px] border border-dashed border-line text-muted"><Icon name="photo" /></span>}
        <input id={i} type="file" accept="image/jpeg,image/png,image/webp" className="min-h-12 min-w-0 max-w-full flex-1"
          aria-describedby={`${i}-hint`} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>
      <span id={`${i}-hint`} className="hint" aria-live="polite">{busy ? "Uploading…" : "JPG, PNG or WebP, up to 5 MB. Members can see it."}</span>
      {err && <span role="alert" className="font-semibold text-error">{err}</span>}
    </div>
  );
}

/** A one-button form for a status change (close, mark filled, delete). Asks first when `confirm` is set. */
export function StatusButtons({ action, id, buttons }: {
  action: Action; id: string; buttons: { op: string; label: string; pending: string; variant?: ButtonVariant; confirm?: string }[];
}) {
  const [res, run] = useActionState<FormResult, FormData>(action, null);
  return (
    <form action={run} className="grid gap-3"
      onSubmit={(e) => {
        const op = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
        const b = buttons.find((x) => x.op === op);
        if (b?.confirm && !window.confirm(b.confirm)) e.preventDefault();
      }}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {buttons.map((b) => <Submit key={b.op} name="op" value={b.op} variant={b.variant ?? "secondary"} pendingText={b.pending}>{b.label}</Submit>)}
      </div>
      {res && <p role={res.ok ? "status" : "alert"} className={res.ok ? "rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3" : "error-box"}>{res.message}</p>}
    </form>
  );
}
