"use client";
import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { addGoalAction, type GoalResult } from "../../actions/add-goal";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { HorseOptions } from "@/components/horses/horse-options";
import { GOAL_KINDS, type Units } from "../../domain/ride-core";
import { appName, suggestType, whereFor, type GoalTypeEntry } from "../../domain/goal-type";

const OWN = "__own";

export function GoalForm({ horses, units, types }: { horses: { id: string; name: string }[]; units: Units; types: GoalTypeEntry[] }) {
  const [round, setRound] = useState(0);
  const [kind, setKind] = useState<string>("rides_per_week");
  const [title, setTitle] = useState("");
  const [type, setType] = useState("");
  const [edited, setEdited] = useState(false);
  const [result, action, pending] = useActionState<GoalResult, FormData>(async (prev, fd) => {
    let r: GoalResult;
    try { r = await addGoalAction(prev, fd); } catch { r = { ok: false, message: "No signal. Nothing was saved: try again." }; }
    if (r?.ok) { setRound((n) => n + 1); setTitle(""); setType(""); }
    setEdited(false);
    return r;
  }, null);
  const id = useId();
  const targetLabel = kind === "rides_per_week" ? "Rides a week" : kind === "minutes_per_week" ? "Minutes a week"
    : kind === "run_time" ? "Run time to beat (seconds)" : kind === "distance_month" ? `Distance a month (${units === "metric" ? "km" : "miles"})` : "";
  const found = type === "" ? suggestType(title, types) : null;
  const twice = result?.duplicate === true && !edited;
  // Sent by hand so the boxes keep what was typed when the answer is "not saved".
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  return (
    <form onSubmit={send} onChange={() => setEdited(true)} className="grid gap-4" key={round}>
      {twice && <input type="hidden" name="anyway" value="1" />}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="How should it be counted?" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {GOAL_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </Field>
        {kind !== "custom" && (
          <Field label={targetLabel} htmlFor={`${id}-target`}>
            <TextInput id={`${id}-target`} name="target" inputMode="decimal" required maxLength={12} autoComplete="off" />
          </Field>
        )}
        <Field label={kind === "custom" ? "Your goal" : "Name it (optional)"} htmlFor={`${id}-title`}
          hint={kind === "custom" ? "For example: canter a full pattern without breaking." : "We'll name it for you if you leave this empty."}>
          <TextInput id={`${id}-title`} name="title" maxLength={120} required={kind === "custom"} aria-describedby={`${id}-title-hint`} autoComplete="off"
            value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="What is it about?" htmlFor={`${id}-type`}>
          <Select id={`${id}-type`} name="type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Work it out from the words</option>
            {types.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            <option value={OWN}>Something of my own</option>
          </Select>
          <p className="hint" aria-live="polite">
            {found ? `Looks like: ${found.label}.${whereFor(found).app === "riding" ? "" : ` It goes under ${appName(whereFor(found).app)}, apart from your riding goals.`}` : ""}
          </p>
        </Field>
        {type === OWN && (
          <Field label="Your own kind of goal" htmlFor={`${id}-own`}>
            <TextInput id={`${id}-own`} name="own" required maxLength={60} autoComplete="off" />
          </Field>
        )}
        <Field label="Horse (optional)" htmlFor={`${id}-horse`}>
          <Select id={`${id}-horse`} name="horse" defaultValue="">
            <option value="">Any horse</option>
            <HorseOptions horses={horses} />
          </Select>
        </Field>
        <Field label="Finish by (optional)" htmlFor={`${id}-ends`}>
          <TextInput id={`${id}-ends`} name="ends" type="date" />
        </Field>
      </div>
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : twice ? "Save it anyway" : "Set goal"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
