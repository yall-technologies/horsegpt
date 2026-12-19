"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { saveSetupForm, type FormSetupState } from "../actions/save-setup-form";
import { EVENTS, ROLE_INFO } from "../config/setup-choices";
import { US_STATES } from "@/lib/states";
import { Button, Icon, buttonClass, cx } from "@/components/ui";

type Acc = { first_name: string; last_name: string; city: string | null; state: string | null; roles: string[] };

// Step 2 after joining. The plain form: everything here can be filled with taps and typing, no chat.
// "A few quick questions" goes on to the chat for role-by-role follow-ups; "Save profile" finishes here.
export function SetupForm({ acc }: { acc: Acc }) {
  const [s, action, pending] = useActionState<FormSetupState, FormData>(saveSetupForm, {});
  const [roles, setRoles] = useState<string[]>(acc.roles);
  const [evs, setEvs] = useState<string[]>([]);
  const toggle = (set: (f: (v: string[]) => string[]) => void, x: string) => set((v) => (v.includes(x) ? v.filter((y) => y !== x) : [...v, x]));
  const big = "input min-h-14 text-[17px] md:min-h-12 md:text-base";
  const haveName = Boolean(acc.first_name.trim() && acc.last_name.trim());
  const bad = (f: string) => s.field === f || undefined;
  return (
    <form action={action} className="mt-7 grid gap-7" noValidate>
      {roles.map((r) => <input key={r} type="hidden" name="roles" value={r} />)}
      {evs.map((e) => <input key={e} type="hidden" name="events" value={e} />)}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}

      <div className="grid gap-5 md:grid-cols-[132px_1fr] md:gap-7">
        <div aria-hidden="true" className="hidden h-[132px] w-[132px] place-items-center rounded-full border-[1.5px] border-dashed border-gold-line text-center text-[14px] text-muted md:grid">
          <span className="grid justify-items-center gap-1"><Icon name="image" size={22} />Photo later</span>
        </div>
        <div className="grid gap-5">
          {haveName ? (
            <>
              <input type="hidden" name="first_name" value={acc.first_name} />
              <input type="hidden" name="last_name" value={acc.last_name} />
              <p className="text-[17px]">Signed up as <strong>{acc.first_name} {acc.last_name}</strong>. <Link href="/account" className="inline-flex min-h-11 items-center font-semibold">Change name</Link></p>
            </>
          ) : (
          <div className="grid gap-5 sm:grid-cols-2">
              <div className="field"><label htmlFor="first_name">First name</label>
                <input id="first_name" name="first_name" className={big} defaultValue={acc.first_name} maxLength={60} autoComplete="given-name" aria-invalid={bad("first_name")} /></div>
              <div className="field"><label htmlFor="last_name">Last name</label>
                <input id="last_name" name="last_name" className={big} defaultValue={acc.last_name} maxLength={60} autoComplete="family-name" aria-invalid={bad("last_name")} /></div>
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="field"><label htmlFor="town">Home town <span className="font-normal text-muted">(optional)</span></label>
              <input id="town" name="town" className={big} defaultValue={acc.city ?? ""} maxLength={80} autoComplete="address-level2" aria-invalid={bad("town")} /></div>
            <div className="field"><label htmlFor="state">State <span className="font-normal text-muted">(optional)</span></label>
              <select id="state" name="state" className={big} defaultValue={acc.state ?? ""} aria-invalid={bad("state")}>
                <option value="">Outside the US, or prefer not to say</option>
                {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select></div>
          </div>
        </div>
      </div>

      <fieldset className="grid gap-2.5" aria-invalid={bad("roles")}>
        <legend className="mb-2.5 font-semibold">I am a&hellip; <span className="font-normal text-muted">pick all that fit</span></legend>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {ROLE_INFO.map((r) => {
            const on = roles.includes(r.key);
            return (
              <button key={r.key} type="button" aria-pressed={on} onClick={() => toggle(setRoles, r.key)}
                className={cx("relative grid min-h-[88px] content-start gap-0.5 rounded-[14px] border-[1.5px] p-3.5 pr-9 text-left",
                  on ? "border-teal bg-soft" : "border-line bg-card hover:bg-side")}>
                <span className="font-bold">{r.label}</span>
                <span className="text-[14.5px] text-muted">{r.sub}</span>
                {on && <span aria-hidden="true" className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-full bg-teal text-white"><Icon name="check" size={15} /></span>}
              </button>
            );
          })}
        </div>
      </fieldset>

      {(roles.length === 0 || roles.some((r) => ["rider", "trainer", "fan"].includes(r))) && <fieldset className="grid gap-2.5">
        <legend className="mb-2.5 font-semibold">Events <span className="font-normal text-muted">(optional) pick any</span></legend>
        <div className="flex flex-wrap gap-2">
          {EVENTS.filter((e) => e !== "Other (type it)").map((e) => {
            const on = evs.includes(e);
            return (
              <button key={e} type="button" aria-pressed={on} onClick={() => toggle(setEvs, e)}
                className={cx("inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] px-4 font-semibold",
                  on ? "border-teal bg-teal text-white" : "border-line bg-card text-ink hover:bg-soft")}>
                {on && <Icon name="check" size={17} />}{e}
              </button>
            );
          })}
        </div>
      </fieldset>}

      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          <Button type="submit" name="go" value="chat" variant="primary" disabled={pending} icon="chat" className="w-full sm:w-auto">
            {pending ? "Saving…" : "Next: a few quick questions"}
          </Button>
          <Button type="submit" name="go" value="save" variant="secondary" disabled={pending} className="w-full sm:w-auto">Save profile and finish</Button>
          <Link href="/chat" className={buttonClass("ghost", "md", "w-full sm:w-auto underline")}>Skip for now</Link>
        </div>
        <p className="text-[14.5px] text-muted">The questions ask a few follow-ups for what you picked, one at a time, each with Skip. Prefer this form? Save and finish now.</p>
      </div>
    </form>
  );
}
