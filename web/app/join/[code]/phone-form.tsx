"use client";
import { useActionState } from "react";
import { phoneStep, type PhoneState } from "./phone-actions";
import { US_STATES } from "@/lib/states";

export function PhoneJoinForm({ code }: { code: string }) {
  const [s, action, pending] = useActionState<PhoneState, FormData>(phoneStep, {});
  const bad = (f: string) => s.field === f || undefined;
  if (s.step === "code") {
    return (
      <form action={action} className="grid gap-4" noValidate>
        <input type="hidden" name="code" value={code} />
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <p>We texted a code to {s.phone}.</p>
        <div className="field">
          <label htmlFor="token">Text code</label>
          <input id="token" name="token" inputMode="numeric" autoComplete="one-time-code" className="input" required
            maxLength={8} aria-invalid={bad("token")} />
        </div>
        <button className="btn btn-primary" disabled={pending}>{pending ? "Checking…" : "Confirm and make my account"}</button>
      </form>
    );
  }
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="code" value={code} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="p_first_name">First name</label>
          <input id="p_first_name" name="first_name" autoComplete="given-name" className="input" required maxLength={60}
            defaultValue={s.fields?.first_name} aria-invalid={bad("first_name")} />
        </div>
        <div className="field">
          <label htmlFor="p_last_name">Last name</label>
          <input id="p_last_name" name="last_name" autoComplete="family-name" className="input" required maxLength={60}
            defaultValue={s.fields?.last_name} aria-invalid={bad("last_name")} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="phone">Cell phone</label>
        <span className="hint" id="phone-hint">Use the number this invite was sent to. We'll text you a code.</span>
        <input id="phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" className="input" required
          aria-describedby="phone-hint" defaultValue={s.fields?.phone} aria-invalid={bad("phone")} />
      </div>
      <div className="field">
        <label htmlFor="p_state">State you live in</label>
        <select id="p_state" name="state" className="input" defaultValue={s.fields?.state ?? ""} aria-invalid={bad("state")}>
          <option value="">Outside the US, or prefer not to say</option>
          {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Sending a code…" : "Text me a code"}</button>
    </form>
  );
}
