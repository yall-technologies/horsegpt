"use client";
import { useActionState, useState } from "react";
import { saveFormAction, signAction, type WaiverResult } from "./actions";

const Msg = ({ s }: { s: WaiverResult }) => (s ? <p role={s.ok ? "status" : "alert"} className={s.ok ? "font-semibold text-ok" : "text-error"}>{s.message}</p> : null);

export function FormEditor({ profile, form }: { profile: string; form?: { id: string; title: string; body: string; kind: string; active: boolean } }) {
  const [s, act, pending] = useActionState(saveFormAction, null);
  return (
    <form action={act} className="grid gap-3">
      <input type="hidden" name="profile" value={profile} />
      {form && <input type="hidden" name="id" value={form.id} />}
      <label className="grid gap-1"><span className="font-semibold">Title</span>
        <input name="title" required maxLength={120} defaultValue={form?.title} className="input" placeholder="Liability waiver" /></label>
      <label className="grid gap-1"><span className="font-semibold">Kind</span>
        <select name="kind" defaultValue={form?.kind ?? "waiver"} className="input">
          <option value="waiver">Liability waiver</option><option value="boarding">Boarding agreement</option><option value="lesson">Lesson agreement</option>
          <option value="training">Training agreement</option><option value="sale">Sale or lease contract</option><option value="other">Other</option>
        </select></label>
      <label className="grid gap-1"><span className="font-semibold">Full text people agree to</span>
        <textarea name="body" required minLength={20} maxLength={20000} rows={8} defaultValue={form?.body} className="input" /></label>
      {form && <label className="flex items-center gap-2"><input type="checkbox" name="active" value="no" defaultChecked={!form.active} className="h-5 w-5" />Stop taking signatures (past ones are kept)</label>}
      <button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? "Saving…" : form ? "Save changes" : "Save form"}</button>
      <Msg s={s} />
    </form>
  );
}

export function SignForm({ form }: { form: string }) {
  const [s, act, pending] = useActionState(signAction, null);
  const [minor, setMinor] = useState(false);
  return (
    <form action={act} className="grid gap-3">
      <input type="hidden" name="form" value={form} />
      <label className="flex items-center gap-2"><input type="checkbox" checked={minor} onChange={(e) => setMinor(e.target.checked)} className="h-5 w-5" />I&apos;m a parent or guardian signing for a rider under 18</label>
      {minor && <label className="grid gap-1"><span className="font-semibold">Rider&apos;s name</span><input name="for_minor" maxLength={120} className="input" /></label>}
      <label className="grid gap-1"><span className="font-semibold">Horse (optional)</span><input name="horse" maxLength={120} className="input" /></label>
      <label className="flex items-start gap-2"><input type="checkbox" name="agree" value="yes" required className="mt-1 h-5 w-5" />I have read and agree to the text above.</label>
      <label className="grid gap-1"><span className="font-semibold">Type your full name to sign</span><input name="typed_name" required minLength={3} maxLength={120} className="input" autoComplete="name" /></label>
      <button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? "Signing…" : "Sign"}</button>
      <Msg s={s} />
    </form>
  );
}
