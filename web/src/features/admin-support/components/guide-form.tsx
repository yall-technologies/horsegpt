"use client";
import { useId } from "react";
import { areaWords, type Guide } from "../domain/guide-blocks";
import { saveGuideAction } from "../services/save-guide-action";
import { ReasonForm } from "./reason-form";

const NEXT_SORT = 100;

/** Change a guide, or write a new one (no guide). */
export function GuideForm({ guide }: { guide: Guide | null }) {
  const id = useId();
  const box = (name: string, label: string, value: string, extra: object = {}) => (
    <div className="field"><label htmlFor={`${id}-${name}`}>{label}</label><input id={`${id}-${name}`} name={name} className="input" defaultValue={value} {...extra} /></div>
  );
  return (
    <ReasonForm action={saveGuideAction} hidden={guide ? { id: guide.id } : {}} idPrefix={id}
      buttons={[{ value: "show", label: "Save and show to members", variant: "primary" }, { value: "hide", label: "Save, keep hidden" }]}>
      {box("title", "Title", guide?.title ?? "", { required: true, minLength: 2, maxLength: 160 })}
      {box("area", "Who it is for", guide ? areaWords(guide.area) : "", { required: true, minLength: 2, maxLength: 40 })}
      {box("screen", "Screen it is about (optional)", guide?.screen_path ?? "", { maxLength: 200 })}
      {box("sort", "Order in its group", String(guide?.sort ?? NEXT_SORT), { type: "number", required: true, min: 0, max: 9999 })}
      <div className="field"><label htmlFor={`${id}-body`}>The guide</label>
        <textarea id={`${id}-body`} name="body" className="input" rows={8} required maxLength={20000} defaultValue={guide?.body ?? ""} aria-describedby={`${id}-how`} />
        <span id={`${id}-how`} className="hint">One line per step. Start a step with 1. and a point with a dash.</span></div>
    </ReasonForm>
  );
}
