"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { savePrefs } from "../../actions/save-prefs";
import type { Prefs } from "../../domain/types";
import { Said } from "../parts/said";
import { SwitchLine } from "../parts/switch-line";

const WHO = [["everyone", "Any member", "Someone you don't know lands in Requests first."], ["people_i_know", "Only people I know", "People you follow, share a barn or team with, or already write to."]] as const;

export function PrefsForm({ prefs }: { prefs: Prefs }) {
  const [r, run, busy] = useActionState(savePrefs, {});
  return (
    <form onSubmit={keepTyped(run)} className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[19px] font-semibold">Who can write to you first</legend>
        {WHO.map(([v, label, why]) => (
          <label key={v} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border border-line bg-card px-4 py-3">
            <input type="radio" name="who" value={v} defaultChecked={prefs.who === v} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-teal)]" />
            <span className="grid"><span className="font-semibold">{label}</span><span className="text-[15px] text-muted">{why}</span></span>
          </label>
        ))}
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[19px] font-semibold">What others see</legend>
        <SwitchLine name="receipts" label="Show when I read a message" why="If you turn this off, you also stop seeing when others read yours." on={prefs.receipts} />
        <SwitchLine name="presence" label="Show when I'm active" why="If you turn this off, you also stop seeing others. It never shows for members under 18." on={prefs.presence} />
      </fieldset>
      <Said r={r} />
      <Button type="submit" variant="primary" disabled={busy} className="justify-self-start">{busy ? "Saving…" : "Save"}</Button>
    </form>
  );
}
