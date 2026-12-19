"use client";
import Link from "next/link";
import { useActionState } from "react";
import { addChildAction, type ChildState } from "../actions/add-child-action";
import { Button } from "@/components/ui";

const ok = "rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold text-ok";

// Add a child rider (under 18, run by the parent). The AI-training box is the parent's own yes; it starts unticked
// and can be changed later on the same page.
export function AddChildForm() {
  const [s, run, pending] = useActionState<ChildState, FormData>(addChildAction, {});
  return (
    <form action={run} className="grid gap-3">
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className={ok}>{s.done}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label htmlFor="c-first">First name</label><input id="c-first" name="first" className="input" required maxLength={60} autoComplete="off" /></div>
        <div className="field"><label htmlFor="c-last">Last name</label><input id="c-last" name="last" className="input" required maxLength={60} autoComplete="off" /></div>
      </div>
      <div className="field"><label htmlFor="c-birth">Birthday</label><input id="c-birth" name="birth" type="date" className="input" required /></div>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" name="agree" value="yes" required className="mt-1 size-5" />
        <span>I&rsquo;m this child&rsquo;s parent or guardian, and I agree to the <Link href="/legal/parent-accounts">children&rsquo;s privacy terms</Link>.</span>
      </label>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" name="ai_training" value="yes" className="mt-1 size-5" />
        <span>Yes, my child&rsquo;s horse and riding info can help train HorseGPT&rsquo;s AI. Their name, age and anything that identifies them is removed first. You can change this any time.</span>
      </label>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">{pending ? "Adding…" : "Add child rider"}</Button>
    </form>
  );
}
