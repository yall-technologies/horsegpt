"use client";
import { startTransition, useActionState } from "react";
import { Button } from "@/components/ui";
import type { FormState } from "./reason-form";

const TOPICS = [["pedigree", "Pedigree"], ["barrel_rules", "Barrel racing rules"], ["horse_care", "Horse care"], ["results", "Results"], ["app_help", "How to use HorseGPT"], ["other", "Other"]];

export function AddQuestion({ action }: { action: (s: FormState, f: FormData) => Promise<FormState> }) {
  const [s, run, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(e.currentTarget);
      startTransition(() => run(fd));
    }}>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 font-semibold text-ok">{s.done}</p>}
      <div className="field">
        <label htmlFor="aq-question">Question, the way a member would ask it</label>
        <textarea id="aq-question" name="question" className="input" rows={2} minLength={5} maxLength={500} required />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="field min-w-48">
          <label htmlFor="aq-topic">Topic</label>
          <select id="aq-topic" name="topic" className="input" defaultValue="pedigree">
            {TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <label className="flex min-h-12 items-center gap-3 text-[15px] font-semibold">
          <input type="checkbox" name="expects_source" defaultChecked className="h-6 w-6 accent-teal" />
          The answer must cite a source
        </label>
      </div>
      <Button type="submit" variant="primary" icon="plus" disabled={pending} className="justify-self-start">{pending ? "Adding…" : "Add question"}</Button>
    </form>
  );
}
