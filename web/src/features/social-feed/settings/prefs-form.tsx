"use client";
import { useActionState } from "react";
import { prefsAction, type FormState } from "../posts/social-actions";
import { NOTIF_CATEGORIES } from "../domain/social-core";
import { buttonClass } from "@core/ui";

import { need } from "@core/data/need";
// SOC-22: notification settings by category, in the app and by email.
export function PrefsForm({ prefs }: { prefs: { category: string; in_app: boolean; email: boolean }[] }) {
  const [s, action, pending] = useActionState<FormState, FormData>(prefsAction, {});
  const rows = prefs.filter((p) => NOTIF_CATEGORIES[p.category]);
  return (
    <form action={action} className="grid gap-4">
      <div className="overflow-hidden rounded-[16px] border border-line bg-card">
        <div className="hidden grid-cols-[minmax(0,1fr)_88px_88px] items-center gap-2 border-b border-line bg-side px-4 py-2 text-[14px] font-semibold text-muted md:grid" aria-hidden="true">
          <span>What</span><span className="text-center">In the app</span><span className="text-center">Email</span>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((p) => {
            const c = need(NOTIF_CATEGORIES[p.category], "NOTIF_CATEGORIES[p.category]");
            const locked = p.category === "safety";
            return (
              <li key={p.category} className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_88px_88px] md:items-center">
                <input type="hidden" name={`seen-${p.category}`} value="1" />
                <div>
                  <p className="font-semibold">{c.label}</p>
                  <p className="text-[14.5px] text-muted">{c.hint}</p>
                </div>
                <label className="flex min-h-12 items-center gap-2 md:justify-center">
                  <input type="checkbox" name={`app-${p.category}`} defaultChecked={p.in_app || locked} disabled={locked} className="h-5 w-5 accent-[var(--color-teal)]" />
                  <span className="md:sr-only">In the app<span className="sr-only">: {c.label}</span></span>
                </label>
                <label className="flex min-h-12 items-center gap-2 md:justify-center">
                  <input type="checkbox" name={`email-${p.category}`} defaultChecked={p.email} className="h-5 w-5 accent-[var(--color-teal)]" />
                  <span className="md:sr-only">Email<span className="sr-only">: {c.label}</span></span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && !s.error && <p role="status" className="font-semibold text-ok">Saved.</p>}
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "w-full sm:w-auto sm:justify-self-start")}>{pending ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
