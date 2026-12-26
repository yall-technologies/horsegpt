"use client";
import { useId } from "react";
import { GROUP_ABOUT_MAX, JOIN_RULES } from "@/lib/groups-core";

export type GroupStart = { about?: string | null; joinRule?: string; hidden?: boolean; city?: string | null; state?: string | null; donateUrl?: string | null };

/** What a group says and how it's joined. The same boxes start a group and change one. */
export function GroupFields({ start }: { start: GroupStart }) {
  const id = useId();
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-about`}>About the group (optional)</label>
        <textarea id={`${id}-about`} name="about" rows={4} maxLength={GROUP_ABOUT_MAX} defaultValue={start.about ?? ""} className="input resize-y py-3" />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">How do people join?</legend>
        {JOIN_RULES.map((r) => (
          <label key={r.value} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-[12px] border border-line px-3 py-2.5 has-[:checked]:border-ink has-[:checked]:bg-soft">
            <input type="radio" name="join_rule" value={r.value} defaultChecked={r.value === (start.joinRule ?? "ask")} className="mt-0.5 h-5 w-5 accent-[var(--color-teal)]" />
            <span><span className="font-semibold">{r.label}</span><span className="block text-[15px] text-muted">{r.hint}</span></span>
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-12 cursor-pointer items-start gap-3">
        <input type="checkbox" name="hidden" className="mt-1 h-5 w-5 accent-[var(--color-teal)]" defaultChecked={start.hidden} key={String(start.hidden)} />
        <span><span className="font-semibold">Hide from search</span><span className="block text-[15px] text-muted">Only members and people you invite can find it.</span></span>
      </label>
      <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
        <div className="field">
          <label htmlFor={`${id}-city`}>Town (optional)</label>
          <input id={`${id}-city`} name="city" defaultValue={start.city ?? ""} maxLength={80} className="input" autoComplete="address-level2" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-state`}>State</label>
          <input id={`${id}-state`} name="state" defaultValue={start.state ?? ""} maxLength={2} className="input uppercase" autoComplete="address-level1" placeholder="UT" />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-donate`}>Donation page link (optional)</label>
        <input id={`${id}-donate`} name="donate_url" defaultValue={start.donateUrl ?? ""} type="url" inputMode="url" maxLength={300} placeholder="https://" className="input" aria-describedby={`${id}-donate-h`} />
        <p id={`${id}-donate-h`} className="hint">For rescues, therapy programs and clubs: a link to your own donation page. HorseGPT never takes money.</p>
      </div>
    </>
  );
}
