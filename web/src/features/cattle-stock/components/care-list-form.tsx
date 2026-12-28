"use client";
import { useId, useState, type KeyboardEvent } from "react";
import { Button } from "@core/ui/button";
import { Field, Select, TextInput } from "@/components/care/fields";
import { saveCareListAction } from "../actions/save-care-list";
import { TEXT, WIDE } from "../config/limits";
import { say, type FormResult } from "../domain/form";
import type { CareStep } from "../domain/types";
import { OTHER } from "../domain/words";
import { careStepWords } from "./animal-lines";
import { StockForm } from "./stock-form";

const LONGEST_DAYS = 3650;
const MOST_STEPS = 20;
const EMPTY = { kind: "", typed: "", product: "", dose: "", next: "", hold: "" };
const count = (raw: string, most: number) => { const n = Number(raw); return !raw.trim() ? undefined : Number.isInteger(n) && n > 0 && n <= most ? n : NaN; };

/** Names a care list and adds its steps one at a time. */
export function CareListForm({ kinds }: { kinds: string[] }) {
  const id = useId();
  const [steps, setSteps] = useState<CareStep[]>([]), [d, setD] = useState(EMPTY), [problem, setProblem] = useState("");
  const words = kinds.includes(OTHER) ? kinds : [...kinds, OTHER];
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => { setD({ ...d, [k]: e.target.value }); setProblem(""); };
  const add = () => {
    const kind = (d.kind === OTHER ? d.typed.trim() || OTHER : d.kind).trim(), nextDays = count(d.next, LONGEST_DAYS), holdDays = count(d.hold, WIDE.holdDays);
    if (!kind) return setProblem("Pick what kind of care this step is.");
    if (Number.isNaN(nextDays)) return setProblem(`Days until due again is a number from 1 to ${LONGEST_DAYS}.`);
    if (Number.isNaN(holdDays)) return setProblem(`Days before it can be sold is a number from 1 to ${WIDE.holdDays}.`);
    if (steps.length >= MOST_STEPS) return setProblem(`A list holds up to ${MOST_STEPS} steps.`);
    setSteps([...steps, { kind, product: d.product.trim() || undefined, dose: d.dose.trim() || undefined, nextDays, holdDays }]);
    setD(EMPTY); setProblem("");
  };
  const enter = (e: KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  const save = async (prev: FormResult, f: FormData) => (Object.values(d).some((v) => v.trim()) ? say(false, "Press Add step to keep the step you started, or clear it.") : saveCareListAction(prev, f));
  const box = (k: "product" | "dose" | "next" | "hold", label: string, max: number, numeric?: boolean) => (
    <Field label={label} htmlFor={`${id}-${k}`}><TextInput id={`${id}-${k}`} value={d[k]} onChange={set(k)} onKeyDown={enter} maxLength={max} inputMode={numeric ? "numeric" : undefined} autoComplete="off" /></Field>
  );
  return (
    <StockForm action={save} submit="Save list" icon="check" variant="secondary" hidden={{ steps: JSON.stringify(steps) }} onDone={() => { setSteps([]); setD(EMPTY); }}>
      <Field label="List name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={TEXT.name} placeholder="Branding day" autoComplete="off" onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} /></Field>
      {steps.length > 0 && (
        <ol className="grid gap-1">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-2 rounded-[12px] border border-line px-3 py-1">
              <span className="min-w-0 flex-1 long-text">{i + 1}. {careStepWords(s)}</span>
              <Button size="sm" variant="ghost" onClick={() => setSteps(steps.filter((_s, at) => at !== i))}>Remove<span className="sr-only"> step {i + 1}</span></Button>
            </li>
          ))}
        </ol>
      )}
      <fieldset className="grid gap-3">
        <legend className="mb-2 font-semibold">Add a step</legend>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Kind of care" htmlFor={`${id}-kind`}><Select id={`${id}-kind`} value={d.kind} onChange={set("kind")}><option value="">Pick one</option>{words.map((w) => <option key={w} value={w}>{w}</option>)}</Select></Field>
          {d.kind === OTHER && <Field label="Type it in" htmlFor={`${id}-typed`}><TextInput id={`${id}-typed`} value={d.typed} onChange={set("typed")} onKeyDown={enter} maxLength={TEXT.word} autoComplete="off" /></Field>}
          {box("product", "Product", TEXT.line)}
          {box("dose", "Dose", TEXT.word)}
          {box("next", "Days until due again", TEXT.tag, true)}
          {box("hold", "Days before it can be sold", TEXT.tag, true)}
        </div>
        {problem && <p role="alert" className="font-semibold text-error">{problem}</p>}
        <Button size="sm" icon="plus" onClick={add} className="justify-self-start">Add step</Button>
      </fieldset>
    </StockForm>
  );
}
