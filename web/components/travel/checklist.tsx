"use client";
import { useActionState, useOptimistic, useRef, useTransition } from "react";
import { addItemAction, removeItemAction, toggleItemAction, type FormResult } from "@/app/(app)/travel/actions";
import { Icon, cx } from "@/components/ui";
import type { CheckItem } from "@/lib/travel/trip";
import { Note, Submit } from "./ui";

type Op = { t: "toggle"; key: string; done: boolean } | { t: "remove"; key: string } | { t: "add"; label: string };

// The trip's packing and hauling checklist. Ticks show at once and save in the background.
// Every button is a real form, so it also works before the page's script has loaded.
export function Checklist({ tripId, items }: { tripId: string; items: CheckItem[] }) {
  const [list, apply] = useOptimistic(items, (cur: CheckItem[], op: Op) =>
    op.t === "toggle" ? cur.map((i) => (i.key === op.key ? { ...i, done: op.done } : i))
      : op.t === "remove" ? cur.filter((i) => i.key !== op.key)
      : [...cur, { key: `new-${cur.length}`, label: op.label, done: false }]);
  const [, start] = useTransition();
  const [tickState, tick, ticking] = useActionState<FormResult, FormData>(toggleItemAction, null);
  const [removeState, remove, removing] = useActionState<FormResult, FormData>(removeItemAction, null);
  const [addState, add, adding] = useActionState<FormResult, FormData>(addItemAction, null);
  const saving = ticking || removing || adding;
  const touched = Boolean(tickState || removeState || addState) || saving;
  const addBox = useRef<HTMLInputElement>(null);
  const done = list.filter((i) => i.done).length;
  const failed = [tickState, removeState].find((r) => r && !r.ok) ?? null;

  return (
    <section aria-labelledby="checklist-h" className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="checklist-h" className="text-[20px]">Packing and hauling checklist</h2>
        <p className="text-muted"><span className="num font-semibold text-ink">{done}</span> of {list.length} packed
          <span role="status" className={touched ? "ml-2 text-[14.5px]" : "sr-only"}>{touched ? (saving ? " · Saving…" : " · All changes saved") : ""}</span></p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-soft" aria-hidden="true">
        <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} />
      </div>
      {failed && <Note result={failed} />}
      <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
        {list.map((i) => (
          <li key={i.key} className="flex items-center gap-1 pr-1">
            <form className="min-w-0 flex-1" action={(fd) => start(() => { apply({ t: "toggle", key: i.key, done: !i.done }); tick(fd); })}>
              <input type="hidden" name="trip" value={tripId} />
              <input type="hidden" name="key" value={i.key} />
              <input type="hidden" name="done" value={i.done ? "0" : "1"} />
              <button type="submit" role="checkbox" aria-checked={i.done}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-soft">
                <span aria-hidden="true" className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-[6px] border-2",
                  i.done ? "border-teal bg-teal text-white" : "border-line bg-card")}>
                  {i.done && <Icon name="check" size={16} />}
                </span>
                <span className={cx("long-text", i.done && "text-muted line-through")}>{i.label}</span>
              </button>
            </form>
            <form action={(fd) => start(() => { apply({ t: "remove", key: i.key }); remove(fd); })}>
              <input type="hidden" name="trip" value={tripId} />
              <input type="hidden" name="key" value={i.key} />
              <button type="submit" className="grid h-12 w-12 place-items-center rounded-[10px] text-muted hover:bg-soft hover:text-error">
                <Icon name="trash" size={18} /><span className="sr-only">Remove {i.label}</span>
              </button>
            </form>
          </li>
        ))}
        {list.length === 0 && <li className="px-4 py-4 text-muted">The list is empty. Add what you need to bring below.</li>}
      </ul>
      <form action={(fd) => { const label = String(fd.get("label") ?? "").trim(); start(() => { if (label) apply({ t: "add", label }); add(fd); }); if (addBox.current) addBox.current.value = ""; }}
        className="grid gap-2">
        <input type="hidden" name="trip" value={tripId} />
        <label htmlFor="new-item" className="font-semibold">Add to the list</label>
        <div className="flex gap-2">
          <input ref={addBox} id="new-item" name="label" maxLength={120} required placeholder="For example: extra hay net" className="input min-h-14 min-w-0 flex-1 text-[16.5px] md:min-h-12 md:text-base" />
          <Submit busy="Adding…" icon="plus" variant="secondary">Add</Submit>
        </div>
        {addState && !addState.ok && <Note result={addState} />}
      </form>
    </section>
  );
}
