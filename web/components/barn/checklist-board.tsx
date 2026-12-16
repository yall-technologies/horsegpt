"use client";
import { useOptimistic, useState, useTransition } from "react";
import { allDoneAction, deleteChecklistAction, saveChecklistAction, tickAction, type ActionResult } from "@/app/(app)/barn/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState, Icon } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { STARTER_ITEMS, TIME_LABEL, type Checklist } from "@/lib/barn-shared";
import { Bar } from "@/components/riding/dialog";
import { FormDialog, Note } from "./kit";

type Change = { key: string; on: boolean } | { all: string };

/** Daily checklists: one tap per item (shows at once, saves behind it), one tap for "All done". */
export function ChecklistBoard({ lists, ticked }: { lists: Checklist[]; ticked: string[] }) {
  const [shown, change] = useOptimistic(new Set(ticked), (cur: Set<string>, c: Change) => {
    const next = new Set(cur);
    if ("all" in c) { for (const l of lists) if (l.id === c.all) for (const i of l.items) next.add(`${l.id}:${i.key}`); }
    else if (c.on) next.add(c.key); else next.delete(c.key);
    return next;
  });
  const [, start] = useTransition();
  const [note, setNote] = useState<ActionResult | null>(null);
  const [editing, setEditing] = useState<Checklist | "new" | null>(null);
  const [different, setDifferent] = useState<Record<string, boolean>>({});
  const [text, setText] = useState<Record<string, string>>({});

  const toggle = (l: Checklist, key: string, on: boolean) => start(async () => {
    change({ key: `${l.id}:${key}`, on });
    const r = await tickAction(l.id, key, on, !!different[l.id]);
    if (!r.ok) setNote(r); else setNote(null);
  });
  const finish = (l: Checklist) => start(async () => {
    change({ all: l.id });
    setNote(await allDoneAction(l.id, !!different[l.id], text[l.id] ?? ""));
  });

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon="plus" onClick={() => setEditing("new")} className="max-md:w-full">Make a checklist</Button>
      </div>
      <Note r={note} />
      {lists.length === 0 ? (
        <EmptyState icon="check" title="No checklists yet" body="Make a list for your rounds, like Morning rounds: water, feed, turnout, stalls. Tick items off through the day.">
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => setEditing("new")}>Make a checklist</Button>
          </div>
        </EmptyState>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {lists.map((l) => {
            const done = l.items.filter((i) => shown.has(`${l.id}:${i.key}`)).length;
            const total = l.items.length;
            const all = total > 0 && done === total;
            return (
              <li key={l.id} className="grid content-start gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5" aria-label={l.name}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[18px] long-text">{l.name}</h2>
                    <p className="text-[15px] text-muted">{l.timeOfDay ? TIME_LABEL[l.timeOfDay] : "Any time"}</p>
                  </div>
                  {all && <Badge tone="ok"><Icon name="check" size={14} />All done</Badge>}
                  <Button size="sm" variant="ghost" icon="pencil" onClick={() => setEditing(l)} aria-label={`Edit ${l.name}`}>Edit</Button>
                </div>
                <p className="num text-[15px]" data-testid="progress">{done} of {total} done</p>
                <Bar pct={total ? (done / total) * 100 : 0} label={`${l.name}: ${done} of ${total} done`} tone={all ? "ok" : "teal"} />
                <ul className="grid gap-2">
                  {l.items.map((i) => {
                    const on = shown.has(`${l.id}:${i.key}`);
                    return (
                      <li key={i.key}>
                        <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(l, i.key, !on)}
                          className={cx("flex min-h-14 w-full items-center gap-3 rounded-[12px] border-[1.5px] px-3.5 text-left text-[16.5px] font-semibold transition-colors",
                            on ? "border-[#B9D8BF] bg-ok-soft" : "border-line bg-card hover:bg-soft")}>
                          <span aria-hidden="true" className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border-2", on ? "border-ok bg-ok text-white" : "border-line bg-white")}>
                            {on && <Icon name="check" size={18} />}
                          </span>
                          <span className={cx("min-w-0 flex-1 long-text", on && "text-muted line-through")}>{i.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {!all && total > 0 && (
                  <details>
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal">All done, with a note</summary>
                    <div className="mt-2 grid gap-3">
                      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={!!different[l.id]} onChange={(e) => setDifferent({ ...different, [l.id]: e.target.checked })} />Something was different today</label>
                      <TextInput aria-label="Note (optional)" placeholder="Note (optional)" maxLength={500} value={text[l.id] ?? ""} onChange={(e) => setText({ ...text, [l.id]: e.target.value })} />
                      <Button variant="primary" icon="check" onClick={() => finish(l)} className="justify-self-start max-md:w-full">Mark all done</Button>
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" || editing === null ? "Make a checklist" : "Change checklist"}
        action={saveChecklistAction} submitLabel={editing === "new" || editing === null ? "Save checklist" : "Save changes"}
        onDone={(r) => { setNote(r); setEditing(null); }}
        deleteLabel="Delete checklist" onDelete={editing && editing !== "new" ? () => deleteChecklistAction(editing.id) : undefined}>
        {editing !== null && <ChecklistFields list={editing === "new" ? null : editing} />}
      </FormDialog>
    </div>
  );
}

function ChecklistFields({ list }: { list: Checklist | null }) {
  const [time, setTime] = useState(list?.timeOfDay ?? "morning");
  const [items, setItems] = useState(list ? list.items.map((i) => i.label).join("\n") : "");
  return (
    <>
      {list && <input type="hidden" name="id" value={list.id} />}
      <Field label="Name" htmlFor="cl-name"><TextInput id="cl-name" name="name" required maxLength={80} defaultValue={list?.name ?? ""} placeholder="For example: Morning rounds" /></Field>
      <Field label="When" htmlFor="cl-time">
        <Select id="cl-time" name="time" value={time} onChange={(e) => setTime(e.target.value)}>
          {Object.entries(TIME_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Field>
      <Field label="Things to check, one per line" htmlFor="cl-items" hint="Up to 60. Ticks are saved by the words, so renaming an item starts it fresh.">
        <TextArea id="cl-items" name="items" required rows={7} value={items} onChange={(e) => setItems(e.target.value)} placeholder={"Water\nFeed\nTurnout"} />
      </Field>
      {!list && !items && STARTER_ITEMS[time] && (
        <Button size="sm" onClick={() => setItems(STARTER_ITEMS[time].join("\n"))} className="justify-self-start">Start with a few ideas</Button>
      )}
    </>
  );
}
