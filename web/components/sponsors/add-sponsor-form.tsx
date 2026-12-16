"use client";
import { useActionState, useEffect, useRef } from "react";
import { addSponsor, type SponsorFormState } from "@/app/(app)/sponsors/actions";
import { Button } from "@/components/ui";

export function AddSponsorForm() {
  const [s, run, pending] = useActionState<SponsorFormState, FormData>(addSponsor, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (s.done) form.current?.reset(); }, [s]);
  return (
    <form ref={form} action={run} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h3 className="text-[17px]">Add a sponsor</h3>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 text-ok">{s.done}</p>}
      <div className="field"><label htmlFor="sp-name">Business name</label>
        <input id="sp-name" name="name" className="input" required maxLength={120} /></div>
      <div className="field"><label htmlFor="sp-blurb">One or two lines <span className="font-normal text-muted">(optional, 280 letters)</span></label>
        <textarea id="sp-blurb" name="blurb" className="input" rows={2} maxLength={280} /></div>
      <div className="field"><label htmlFor="sp-web">Website</label>
        <input id="sp-web" name="website" type="url" className="input" required maxLength={500} placeholder="https://…" inputMode="url" /></div>
      <div className="field"><label htmlFor="sp-cta">Button words <span className="font-normal text-muted">(optional)</span></label>
        <input id="sp-cta" name="cta_label" className="input" maxLength={40} placeholder="Visit website" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field"><label htmlFor="sp-start">Starts <span className="font-normal text-muted">(optional)</span></label>
          <input id="sp-start" name="starts_on" type="date" className="input" /></div>
        <div className="field"><label htmlFor="sp-end">Ends <span className="font-normal text-muted">(optional)</span></label>
          <input id="sp-end" name="ends_on" type="date" className="input" /></div>
      </div>
      <Button type="submit" variant="primary" disabled={pending} className="sm:justify-self-start">{pending ? "Saving…" : "Add sponsor"}</Button>
    </form>
  );
}
