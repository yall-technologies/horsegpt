"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { savePageSetup } from "../../actions/save-page-setup";
import type { PageSetup } from "../../domain/types";
import { Said } from "../parts/said";
import { SwitchLine } from "../parts/switch-line";

export function SetupForm({ page, setup, max, hours }: { page: string; setup: PageSetup; max: number; hours: number }) {
  const [r, run, busy] = useActionState(savePageSetup, {});
  return (
    <form onSubmit={keepTyped(run)} className="grid gap-4">
      <input type="hidden" name="page" value={page} />
      <div className="field"><label htmlFor="hello">Hello message (optional)</label><textarea id="hello" name="hello" defaultValue={setup.hello ?? ""} maxLength={max} rows={2} placeholder="For example: Thanks for writing. We answer before noon." className="input" /><p className="hint">Goes out once, the first time someone writes.</p></div>
      <SwitchLine name="away_on" label="We're away" why={`While this is on, each person gets the away message at most once every ${hours} hours.`} on={setup.away_on} />
      <div className="field"><label htmlFor="away">Away message</label><textarea id="away" name="away" defaultValue={setup.away ?? ""} maxLength={max} rows={2} placeholder="For example: At a show until Monday. For an emergency, call the barn." className="input" /></div>
      <Said r={r} /><Button type="submit" variant="primary" disabled={busy} className="justify-self-start">Save</Button>
    </form>
  );
}
