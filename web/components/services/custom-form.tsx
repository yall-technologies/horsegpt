"use client";
import { useActionState } from "react";
import { requestCustomSoftware, type ServiceFormState } from "@/app/(app)/services/actions";
import { Button } from "@/components/ui";
import { RequestSent } from "./request-sent";

const WANTS: [string, string][] = [
  ["White-label app", "A HorseGPT app with your name and colors"],
  ["Custom feature", "A feature built for your association, show or barn"],
  ["Connect our system", "Connect your entry, results or registry system"],
  ["Something else", "Something else"],
];

export function CustomRequestForm() {
  const [s, run, pending] = useActionState<ServiceFormState, FormData>(requestCustomSoftware, {});
  if (s.ticketNo !== undefined && !s.error) return <RequestSent ticketNo={s.ticketNo} dueAt={s.dueAt} what="custom software" />;
  const v = s.fields ?? {};
  return (
    <form action={run} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5" key={s.error ?? "fresh"}>
      <h2 className="text-[19px]">Tell us what you need</h2>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field"><label htmlFor="c-org">Organization or business</label>
        <input id="c-org" name="org" className="input" required maxLength={160} defaultValue={v.org} /></div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">What you want</legend>
        {WANTS.map(([k, l], i) => (
          <label key={k} className="flex min-h-12 items-center gap-3"><input type="radio" name="want" value={k} defaultChecked={v.want ? v.want === k : i === 0} className="h-5 w-5 accent-teal" />{l}</label>
        ))}
      </fieldset>
      <div className="field"><label htmlFor="c-details">What it should do</label>
        <textarea id="c-details" name="details" className="input" rows={5} required minLength={20} maxLength={4000} defaultValue={v.details} /></div>
      <div className="field"><label htmlFor="c-users">Who would use it <span className="font-normal text-muted">(optional)</span></label>
        <input id="c-users" name="users" className="input" maxLength={500} defaultValue={v.users} placeholder="For example: our 400 members and show secretaries" /></div>
      <div className="field"><label htmlFor="c-when">When you need it <span className="font-normal text-muted">(optional)</span></label>
        <input id="c-when" name="when" className="input" maxLength={120} defaultValue={v.when} /></div>
      <Button type="submit" variant="primary" icon="send" disabled={pending} className="sm:justify-self-start">{pending ? "Sending…" : "Send request"}</Button>
    </form>
  );
}
