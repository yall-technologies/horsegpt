"use client";
import { useId } from "react";
import { CATEGORY_ORDER } from "../config/looks";
import type { HeadDraft } from "../domain/made-draft-model";
import type { FieldProblems } from "../domain/made-problems";
import { AdminIconPicker } from "./admin-icon-picker";
import { AdminTonePicker } from "./admin-tone-picker";
import { BuilderBox, boxProps } from "./builder-box";

const NAME_MAX = 40, TAGLINE_MAX = 60, DESCRIPTION_MAX = 600;
// Account and Admin are kept for HorseGPT's own apps.
const KINDS = CATEGORY_ORDER.slice(0, -2);

/** The app's name, line, kind, picture and color. */
export function BuilderHead({ head, bad, onChange }: { head: HeadDraft; bad: FieldProblems; onChange: (patch: Partial<HeadDraft>) => void }) {
  const id = useId();
  const box = (at: string) => boxProps(`${id}-${at}`, bad[at]);
  return (
    <section aria-label="Name and look" className="grid grid-cols-1 gap-4">
      <BuilderBox id={`${id}-name`} label="Name" bad={bad.name}><input {...box("name")} maxLength={NAME_MAX} value={head.name} onChange={(e) => onChange({ name: e.target.value })} /></BuilderBox>
      <BuilderBox id={`${id}-tagline`} label="One short line about it" bad={bad.tagline}><input {...box("tagline")} maxLength={TAGLINE_MAX} value={head.tagline} onChange={(e) => onChange({ tagline: e.target.value })} /></BuilderBox>
      <BuilderBox id={`${id}-description`} label="What it&rsquo;s for" bad={bad.description}><textarea {...box("description")} rows={3} maxLength={DESCRIPTION_MAX} value={head.description} onChange={(e) => onChange({ description: e.target.value })} /></BuilderBox>
      <BuilderBox id={`${id}-category`} label="Kind of app" bad={bad.category}>
        <select {...box("category")} value={head.category} onChange={(e) => onChange({ category: e.target.value })}>{KINDS.map((c) => <option key={c}>{c}</option>)}</select>
      </BuilderBox>
      <details className="rounded-[16px] border border-line bg-card px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Picture and color</summary>
        <div className="grid gap-4 pb-4">
          <AdminIconPicker value={head.icon} onPick={(icon) => onChange({ icon })} />
          <AdminTonePicker value={head.tone} onPick={(tone) => onChange({ tone })} />
        </div>
      </details>
      <label className="flex min-h-12 cursor-pointer items-center gap-3">
        <input type="checkbox" className="h-6 w-6 shrink-0" checked={head.can_copy} onChange={(e) => onChange({ can_copy: e.target.checked })} />
        Other members can make their own copy
      </label>
    </section>
  );
}
