"use client";
import { useId } from "react";
import { ReasonForm } from "@/components/admin/reason-form";
import { saveAiPresetAction } from "../services/save-ai-preset-action";
import type { AiPool } from "../domain/ai-pool-rows";

type Choice = { id: string; name: string; priority: number | null };
const TOP_PRIORITY = 9; // same bound as ai_preset_models.priority
const LEVELS = Array.from({ length: TOP_PRIORITY }, (_, i) => i + 1);

/** One preset: the name members see, and which models stand behind it, each at a priority (1 tried first) or off. */
export function AiPresetForm({ preset, choices }: { preset: AiPool["presets"][number]; choices: readonly Choice[] }) {
  const id = useId();
  const was = Object.fromEntries(choices.map((c) => [`was:${c.id}`, c.priority === null ? "" : String(c.priority)]));
  return (
    <ReasonForm action={saveAiPresetAction} hidden={{ slug: preset.slug, ...was }} idPrefix={id} rows={1}
      buttons={[{ value: "save", label: `Save ${preset.member_label}`, variant: "primary" }]}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label htmlFor={`${id}-label`}>Name members see</label>
          <input id={`${id}-label`} name="label" className="input" required maxLength={40} defaultValue={preset.member_label} /></div>
        <div className="field"><label htmlFor={`${id}-desc`}>Line under the name</label>
          <input id={`${id}-desc`} name="description" className="input" maxLength={200} defaultValue={preset.description} /></div>
        <div className="field"><label htmlFor={`${id}-on`}>Shown to members</label>
          <select id={`${id}-on`} name="enabled" className="input" defaultValue={String(preset.enabled)}><option value="true">On</option><option value="false">Off</option></select></div>
        <div className="field"><label htmlFor={`${id}-sort`}>Order in the list</label>
          <input id={`${id}-sort`} name="sort" className="input" type="number" min={0} max={10000} inputMode="numeric" defaultValue={String(preset.sort_order)} /></div>
      </div>
      <fieldset className="grid gap-2 rounded-[12px] border border-line p-3">
        <legend className="text-[14px] font-semibold">Models behind it (1 is tried first; same number = split by share of traffic)</legend>
        {choices.length === 0 && <p className="text-[15px] text-muted">Add models to an account first.</p>}
        {choices.map((c) => (
          <div key={c.id} className="flex min-h-11 items-center justify-between gap-3">
            <label htmlFor={`${id}-${c.id}`} className="min-w-0 text-[15px] long-text">{c.name}</label>
            <select id={`${id}-${c.id}`} name={`prio:${c.id}`} className="input w-28" defaultValue={c.priority === null ? "" : String(c.priority)}>
              <option value="">Off</option>{LEVELS.map((n) => <option key={n} value={String(n)}>{n}</option>)}
            </select>
          </div>
        ))}
      </fieldset>
    </ReasonForm>
  );
}
