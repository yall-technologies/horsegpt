"use client";
import { useActionState } from "react";
import { createJob, type JobFormState } from "@/app/(app)/jobs/actions";
import { US_STATES } from "@/lib/states";
import { Button, Icon } from "@/components/ui";
import { JOB_KINDS } from "./kinds";

// Post a job or working-student spot. No phone or email fields: people answer by HorseGPT message.
export function JobForm({ pages, minDate, maxDate, defaultDate }: { pages: { id: string; name: string }[]; minDate: string; maxDate: string; defaultDate: string }) {
  const [s, run, pending] = useActionState<JobFormState, FormData>(createJob, {});
  const v = s.fields ?? {};
  return (
    <form action={run} className="grid gap-5" key={s.error ?? "fresh"}>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="j-title">Job title</label>
        <input id="j-title" name="title" className="input" required minLength={3} maxLength={120} defaultValue={v.title} placeholder="For example: Working student, reining barn" />
      </div>
      <div className="field">
        <label htmlFor="j-kind">Kind of job</label>
        <select id="j-kind" name="kind" className="input" required defaultValue={v.kind ?? ""}>
          <option value="" disabled>Pick one</option>
          {JOB_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="j-disc">Discipline <span className="font-normal text-muted">(optional)</span></label>
        <input id="j-disc" name="discipline" className="input" maxLength={60} defaultValue={v.discipline} placeholder="Barrel racing, hunters, reining…" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field"><label htmlFor="j-city">Town</label>
          <input id="j-city" name="city" className="input" maxLength={80} defaultValue={v.city} autoComplete="address-level2" /></div>
        <div className="field"><label htmlFor="j-state">State</label>
          <select id="j-state" name="state" className="input" defaultValue={v.state ?? ""}>
            <option value="">Pick a state</option>
            {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select></div>
      </div>
      <div className="field">
        <label htmlFor="j-pay">Pay <span className="font-normal text-muted">(optional)</span></label>
        <input id="j-pay" name="pay_text" className="input" maxLength={120} defaultValue={v.pay_text} placeholder="For example: $15 an hour, or lessons and board" />
      </div>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="housing" defaultChecked={v.housing === "on"} className="h-5 w-5 accent-teal" />Housing is included</label>
      <div className="field">
        <label htmlFor="j-desc">What the job is</label>
        <textarea id="j-desc" name="description" className="input" rows={7} required minLength={20} maxLength={4000} defaultValue={v.description}
          aria-describedby="j-desc-hint" />
        <p id="j-desc-hint" className="hint">Hours, horses, skills needed, and what you offer. Leave out phone numbers and emails: people answer by HorseGPT message.</p>
      </div>
      {pages.length > 0 && (
        <div className="field">
          <label htmlFor="j-page">Post for <span className="font-normal text-muted">(optional)</span></label>
          <select id="j-page" name="profile_id" className="input" defaultValue={v.profile_id ?? ""}>
            <option value="">Just me</option>
            {pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="j-exp">Take the post down on</label>
        <input id="j-exp" name="expires_on" type="date" className="input" min={minDate} max={maxDate} defaultValue={v.expires_on || defaultDate} required />
        <p className="hint">Up to 90 days. You can mark it filled sooner.</p>
      </div>
      <label className="flex min-h-12 items-start gap-3 rounded-[12px] border border-line bg-side px-4 py-3">
        <input type="checkbox" name="adult" required className="mt-1 h-5 w-5 shrink-0 accent-teal" />
        <span>This job is only for people 18 or older. <span className="text-muted">HorseGPT job posts never ask for anyone under 18.</span></span>
      </label>
      <Button type="submit" variant="primary" disabled={pending} icon="send" className="sm:justify-self-start">{pending ? "Posting…" : "Post the job"}</Button>
      <p className="flex gap-2 text-[14.5px] text-muted"><Icon name="shield" size={18} className="mt-0.5 shrink-0 text-teal-dark" />Members can report any post. Posts that ask for money up front or personal details are taken down.</p>
    </form>
  );
}
