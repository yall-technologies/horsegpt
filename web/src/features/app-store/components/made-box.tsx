"use client";
import { useId } from "react";
import type { Block, FieldBlock, HorseAnswer } from "../domain/blocks";
import type { RawAnswers } from "../domain/made-entry";

type Checklist = Extract<Block, { type: "checklist" }>;
type Put = (key: string, value: string | string[]) => void;
type Props = { raw: RawAnswers; put: Put; horses: readonly HorseAnswer[] };

const TEXT_MAX = 2000;
const TICK = "flex min-h-12 cursor-pointer items-center gap-3";

function pickList(b: FieldBlock, horses: readonly HorseAnswer[]): { value: string; label: string }[] {
  if (b.kind === "horse") return horses.map((h) => ({ value: h.id, label: h.name }));
  if (b.kind === "yes_no") return [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }];
  return (b.options ?? []).map((o) => ({ value: o, label: o }));
}

/** One box to fill in, whatever kind it is. */
export function MadeBox({ block, raw, put, horses }: Props & { block: FieldBlock }) {
  const id = useId();
  const value = typeof raw[block.key] === "string" ? (raw[block.key] as string) : "";
  const hint = [block.hint, block.unit && block.kind === "number" ? block.unit : ""].filter(Boolean).join(". ");
  const shared = { id, value, required: block.required, className: "input", "aria-describedby": hint ? `${id}-hint` : undefined };
  const set = (e: { target: { value: string } }) => put(block.key, e.target.value);
  const number = block.kind === "number" || block.kind === "money";
  return (
    <div className="field">
      <label htmlFor={id}><span>{block.label}</span>{!block.required && <span className="font-normal text-muted"> (optional)</span>}</label>
      {hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
      {block.kind === "long_text" ? <textarea {...shared} rows={3} maxLength={TEXT_MAX} onChange={set} />
        : block.kind === "choice" || block.kind === "yes_no" || block.kind === "horse" ? (
          <select {...shared} onChange={set}>
            <option value="">{block.kind === "horse" && !horses.length ? "You have no horses yet" : "Pick one"}</option>
            {pickList(block, horses).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ) : <input {...shared} type={block.kind === "date" ? "date" : "text"} inputMode={number ? "decimal" : undefined} maxLength={TEXT_MAX} onChange={set} />}
    </div>
  );
}

export function MadeChecklist({ block, raw, put }: Omit<Props, "horses"> & { block: Checklist }) {
  const ticked = Array.isArray(raw[block.key]) ? (raw[block.key] as readonly string[]) : [];
  const flip = (item: string) => put(block.key, ticked.includes(item) ? ticked.filter((x) => x !== item) : [...ticked, item]);
  return (
    <fieldset>
      <legend className="label">{block.label}</legend>
      {block.items.map((item, at) => (
        <label key={`${at}-${item}`} className={TICK}>
          <input type="checkbox" className="h-6 w-6 shrink-0" checked={ticked.includes(item)} onChange={() => flip(item)} /><span className="long-text">{item}</span>
        </label>
      ))}
    </fieldset>
  );
}
