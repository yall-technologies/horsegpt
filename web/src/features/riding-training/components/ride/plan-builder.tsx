"use client";
import { useState, useSyncExternalStore } from "react";
import { FormNote } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { addPlanAction } from "../../actions/add-plan";
import { cleanItems, type PlanItem } from "../../domain/plan-items";
import { WEEKDAYS } from "../../domain/weekdays";
import { DayCard } from "../plans/day-card";
import type { BuilderLists } from "../plans/options";
import { OwnWords } from "../plans/own-words";
import { PlanFields, type PlanHead } from "../plans/plan-fields";
import { useRideAction } from "../plans/use-ride-action";

const USUAL_WEEKS = 4;

// Build a weekly plan: pick exercises for each day. Works without JavaScript too (one exercise a day).
export function PlanBuilder({ horses, today, lists }: { horses: { id: string; name: string }[]; today: string; lists: BuilderLists }) {
  const [result, action, pending] = useRideAction(addPlanAction);
  const [items, setItems] = useState<PlanItem[]>([]);
  const [head, setHead] = useState<PlanHead>({ title: "", subject: "horse", weeks: USUAL_WEEKS, about: "" });
  const js = useSyncExternalStore(() => () => {}, () => true, () => false);
  const change = (h: Partial<PlanHead>) => setHead((x) => ({ ...x, ...h }));
  const pick = (key: string) => {
    const t = lists.templates.find((x) => x.key === key);
    if (!t) return change({ about: "" });
    setItems(cleanItems(t.items, "app"));
    // A name the member typed stays; an empty one, or another template's, takes this template's name.
    const typed = head.title && !lists.templates.some((x) => x.label === head.title);
    change({ subject: t.subject, weeks: t.weeks, about: t.about, title: typed ? head.title : t.label });
  };
  const add = (item: PlanItem) => setItems((xs) => [...xs, item]);
  return (
    <form action={action} className="grid gap-5">
      <PlanFields head={head} change={change} pick={pick} templates={lists.templates} horses={horses} today={today} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-[17px] font-bold">Each week</legend>
        <p className="text-[15px] text-muted">Pick what to do on each day. Leave a day empty for a day off.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {WEEKDAYS.map((name, day) => (
            <DayCard key={name} day={day} name={name} lists={lists} js={js} add={add}
              items={items.map((it, i) => ({ it, i })).filter((x) => x.it.day === day)}
              setMinutes={(i, minutes) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, minutes } : x)))}
              remove={(i) => setItems((xs) => xs.filter((_, j) => j !== i))} />
          ))}
        </div>
        {js && <OwnWords add={add} />}
      </fieldset>
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : "Save plan"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
