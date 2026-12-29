"use client";
import { type ReactNode, useEffect, useOptimistic, useState, useTransition } from "react";
import { allDoneAction, deleteChecklistAction, tickAction, type ActionResult } from "@/app/(app)/barn/actions";
import { saveRoundAction, tickHorseAction } from "@/app/(app)/barn/checklists/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import { Bar } from "@/components/riding/dialog";
import { sendOrKeep, useOldPage, useTick } from "@features/barn-manager";
import { DAY_NAMES, TIME_LABEL } from "@/lib/barn-shared";
import { ROUND_DEFAULT_DUE, TEMPLATES, dueOf, horseCode, itemState, runsOn, toLines, type RoundList, type RoundTick } from "@/lib/rounds";
import { FormDialog, Note } from "./kit";

import { need } from "@core/data/need";
type Horse = { id: string; name: string };
type Change = { key: string; on: boolean } | { all: string };
const hmWords = (t: string) => { const [h = 0, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/** Daily rounds: one tap per item, per-horse items with "something's wrong", one tap for "All done". */
/** While a save is on its way, ask before the page is left or reloaded. */
function useLeaveGuard(busy: boolean) {
  useEffect(() => {
    if (!busy) return;
    const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [busy]);
}

export function ChecklistBoard({ lists, ticks, horses, horsesOf = {}, today, barn, slots = {}, kinds = [] }: { /** For each list, the horses it is ticked for, when that isn't all of them. */ horsesOf?: Record<string, string[]>; slots?: Record<string, ReactNode>; kinds?: readonly { value: string; label: string; lists: string[] }[]; lists: RoundList[]; ticks: RoundTick[]; horses: Horse[]; today: string; barn: string | null }) {
  // A page saved on another day carries that day's ticks, for the lists and for each horse. None of them are today's.
  const old = useOldPage();
  const todays = old ? [] : ticks.filter((t) => t.onDate === today);
  const plain = todays.filter((t) => !/_h[0-9a-f]{12}$/.test(t.itemKey)).map((t) => `${t.checklistId}:${t.itemKey}`);
  const tickOf = useTick();
  const base = new Set(plain);
  const kept = new Set(lists.flatMap((l) => l.items.map((i) => `${l.id}:${i.key}`)).filter((k) => tickOf(`check:${k}`, base.has(k))));
  const [shown, change] = useOptimistic(kept, (cur: Set<string>, c: Change) => {
    const next = new Set(cur);
    if ("all" in c) { for (const l of lists) if (l.id === c.all) for (const i of l.items) next.add(`${l.id}:${i.key}`); }
    else if (c.on) next.add(c.key); else next.delete(c.key);
    return next;
  });
  const [saving, start] = useTransition();
  const [saved, setSaved] = useState(false);
  // A tick shows at once but saves a moment later. Warn before leaving the page while a save is still on its way,
  // so a quick reload or back tap can't lose it (the tick was lost on reload in 3 of 4 test runs before this).
  useLeaveGuard(saving);
  const [note, setNote] = useState<ActionResult | null>(null);
  const [editing, setEditing] = useState<RoundList | "new" | null>(null);
  const [different, setDifferent] = useState<Record<string, boolean>>({});
  const [text, setText] = useState<Record<string, string>>({});

  const toggle = (l: RoundList, key: string, on: boolean) => start(async () => {
    change({ key: `${l.id}:${key}`, on });
    setSaved(false);
    const label = `${l.name}: ${l.items.find((i) => i.key === key)?.label ?? ""}`, args = { list: l.id, key, on, different: !!different[l.id] };
    const r = await sendOrKeep({ kind: "check", target: `check:${l.id}:${key}`, label, args, on }, () => tickAction(l.id, key, on, !!different[l.id]));
    setNote(r.ok ? null : r);
    setSaved(r.ok);
  });
  const finish = (l: RoundList) => start(async () => {
    change({ all: l.id });
    setSaved(false);
    const args = { list: l.id, different: !!different[l.id], note: text[l.id] ?? "" };
    const r = await sendOrKeep({ kind: "checkAll", target: `checkAll:${l.id}`, label: `${l.name}: all done`, args }, () => allDoneAction(args.list, args.different, args.note));
    setNote(r);
    setSaved(r.ok);
  });
  const [kind, setKind] = useState("");
  const picked = kinds.find((k) => k.value === kind);
  const mine = picked ? lists.filter((l) => picked.lists.includes(l.id)) : lists;
  const scheduled = mine.filter((l) => runsOn(l, today));
  const later = mine.filter((l) => !runsOn(l, today));

  const card = (l: RoundList, off = false) => {
    const only = horsesOf[l.id];
    const herd = only ? horses.filter((h) => only.includes(h.id)) : horses;
    const ids = herd.map((h) => h.id);
    const day = todays.filter((t) => t.checklistId === l.id);
    const st = l.items.map((i) => (i.perHorse && ids.length ? itemState(i, day, ids) : { done: shown.has(`${l.id}:${i.key}`), ticked: 0, of: 1, problems: [], notes: [] }));
    const done = st.filter((s) => s.done).length, total = l.items.length, all = total > 0 && done === total;
    const due = dueOf(l);
    return (
      <li key={l.id} className={cx("grid content-start gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5", off && "opacity-80")} aria-label={l.name}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] long-text">{l.name}</h2>
            <p className="text-[15px] text-muted">{l.timeOfDay ? TIME_LABEL[l.timeOfDay] : "Any time"}{due ? `, done by ${hmWords(due)}` : ""}{l.days.length < 7 ? `, ${[...l.days].sort().map((d) => DAY_NAMES[d]).join(" ")}` : ""}</p>
          </div>
          {all && <Badge tone="ok"><Icon name="check" size={14} />All done</Badge>}
          <Button size="sm" variant="ghost" icon="pencil" onClick={() => setEditing(l)} aria-label={`Edit ${l.name}`}>Edit</Button>
        </div>
        {slots[l.id]}
        <p className="num text-[15px]" data-testid="progress">{done} of {total} done</p>
        <Bar pct={total ? (done / total) * 100 : 0} label={`${l.name}: ${done} of ${total} done`} tone={all ? "ok" : "teal"} />
        <ul className="grid gap-2">
          {l.items.map((i, n) => {
            const s = need(st[n], "st[n]");
            if (i.perHorse && ids.length) {
              return <PerHorse key={i.key} list={l} item={i} state={s} horses={herd} dayTicks={day} barn={barn} onNote={setNote} />;
            }
            const waits = Boolean(l.inOrder) && !s.done && st.slice(0, n).some((x) => !x.done);
            return (
              <li key={i.key}>
                <button type="button" role="checkbox" aria-checked={s.done} disabled={waits} onClick={() => toggle(l, i.key, !s.done)}
                  className={cx("flex min-h-14 w-full items-center gap-3 rounded-[12px] border-[1.5px] px-3.5 text-left text-[16.5px] font-semibold transition-colors", s.done ? "border-[#B9D8BF] bg-ok-soft" : "border-line bg-card hover:bg-soft")}>
                  <span aria-hidden="true" className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border-2", s.done ? "border-ok bg-ok text-white" : "border-line bg-white")}>{s.done && <Icon name="check" size={18} />}</span>
                  <span className={cx("min-w-0 flex-1 long-text", s.done && "text-muted line-through")}>{i.label}</span>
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
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon="plus" onClick={() => setEditing("new")} className="max-md:w-full">Make a checklist</Button>
        {kinds.length > 0 && <div className="max-md:w-full"><label htmlFor="cl-kind" className="sr-only">Show which kind</label><Select id="cl-kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Every kind</option>{kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</Select></div>}
      </div>
      <Note r={note} />
      <p role="status" aria-live="polite" data-testid="tick-status" className="min-h-6 text-[15px] text-muted">{saving ? "Saving…" : saved ? "Saved." : ""}</p>
      {lists.length === 0 ? (
        <EmptyState icon="check" title="No checklists yet" body="Start from a ready-made round: morning, night check, weekend, show day or foaling watch. Or make your own.">
          <Button variant="primary" onClick={() => setEditing("new")}>Make a checklist</Button>
        </EmptyState>
      ) : (
        <>
          <ul className="grid gap-4 lg:grid-cols-2">{scheduled.map((l) => card(l))}</ul>
          {later.length > 0 && (
            <section aria-labelledby="h-notoday" className="grid gap-3">
              <h2 id="h-notoday" className="text-[17px] text-muted">Not on today</h2>
              <ul className="grid gap-4 lg:grid-cols-2">{later.map((l) => card(l, true))}</ul>
            </section>
          )}
        </>
      )}
      <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" || editing === null ? "Make a checklist" : "Change checklist"}
        action={saveRoundAction} submitLabel={editing === "new" || editing === null ? "Save checklist" : "Save changes"}
        onDone={(r) => { setNote(r); setEditing(null); }}
        deleteLabel="Delete checklist" onDelete={editing && editing !== "new" ? () => deleteChecklistAction(editing.id) : undefined}>
        {editing !== null && <ChecklistFields list={editing === "new" ? null : editing} />}
      </FormDialog>
    </div>
  );
}

/** One item ticked per horse. "Fine" ticks; "Something's wrong" asks for a few words and an optional photo flag. */
function PerHorse({ list, item, state, horses, dayTicks, barn, onNote }: { list: RoundList; item: RoundList["items"][number]; state: ReturnType<typeof itemState>; horses: Horse[]; dayTicks: RoundTick[]; barn: string | null; onNote: (r: ActionResult | null) => void }) {
  const [open, setOpen] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [photo, setPhoto] = useState(false);
  const [pending, start] = useTransition();
  useLeaveGuard(pending);
  const tickOf = (h: Horse) => dayTicks.find((t) => t.itemKey === `${item.key}_h${horseCode(h.id)}`);
  const send = (h: Horse, on: boolean, problem: boolean) => start(async () => {
    const more = problem ? { problem: true, note: words, photo, round: list.name, item: item.label, barn } : undefined;
    const r = await sendOrKeep({ kind: "checkHorse", target: `checkHorse:${list.id}:${item.key}:${h.id}`, label: `${h.name}: ${item.label}`, args: { list: list.id, key: item.key, horse: h.id, on, ...more }, on }, () => tickHorseAction(list.id, item.key, h.id, on, more));
    onNote(r);
    if (r.ok) { setWrong(null); setWords(""); setPhoto(false); }
  });
  return (
    <li className={cx("rounded-[12px] border-[1.5px]", state.done ? "border-[#B9D8BF] bg-ok-soft" : "border-line bg-card")}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center gap-3 px-3.5 text-left text-[16.5px] font-semibold">
        <span aria-hidden="true" className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border-2", state.done ? "border-ok bg-ok text-white" : "border-line bg-white")}>{state.done && <Icon name="check" size={18} />}</span>
        <span className="min-w-0 flex-1 long-text">{item.label}<span className="block text-[14.5px] font-normal text-muted">Tick each horse: {state.ticked} of {state.of} done{state.problems.length ? `, ${state.problems.length} with a problem` : ""}</span></span>
        <Icon name="more" size={20} />
      </button>
      {open && (
        <ul className="grid gap-2 border-t border-line p-3" aria-label={`Horses for ${item.label}`}>
          {horses.map((h) => {
            const t = tickOf(h);
            return (
              <li key={h.id} className="grid gap-2 rounded-[10px] border border-line bg-white p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 font-semibold long-text">{h.name}</span>
                  {t ? (
                    <>
                      <Badge tone={t.different ? "warn" : "ok"}>{t.different ? "Something's wrong" : "Fine"}</Badge>
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => send(h, false, false)} aria-label={`Undo ${h.name}, ${item.label}`}>Undo</Button>
                    </>
                  ) : (
                    <>
                      <Button size="sm" variant="primary" icon="check" disabled={pending} onClick={() => send(h, true, false)} aria-label={`${h.name} is fine: ${item.label}`}>Fine</Button>
                      <Button size="sm" icon="alert" disabled={pending} onClick={() => setWrong(wrong === h.id ? null : h.id)} aria-label={`Something's wrong with ${h.name}: ${item.label}`}>Something&apos;s wrong</Button>
                    </>
                  )}
                </div>
                {t?.note && <p className="text-[15px] long-text">{t.note.replace("[photo]", "Photo taken.")}</p>}
                {wrong === h.id && !t && (
                  <div className="grid gap-2">
                    <TextInput aria-label={`What looked wrong with ${h.name}`} placeholder="What did you see?" maxLength={400} value={words} onChange={(e) => setWords(e.target.value)} />
                    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={photo} onChange={(e) => setPhoto(e.target.checked)} />I took a photo of it</label>
                    <p className="text-[14px] text-muted">This puts a note on {h.name}&apos;s record and tells its owner in the app.</p>
                    <Button variant="primary" size="sm" disabled={pending || !words.trim()} onClick={() => send(h, true, true)} className="justify-self-start">Save and tell the owner</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

function ChecklistFields({ list }: { list: RoundList | null }) {
  const [name, setName] = useState(list?.name ?? "");
  const [time, setTime] = useState(list?.timeOfDay ?? "morning");
  const [due, setDue] = useState(list ? dueOf(list) ?? "" : ROUND_DEFAULT_DUE.morning);
  const [days, setDays] = useState<number[]>(list?.days ?? [0, 1, 2, 3, 4, 5, 6]);
  const [items, setItems] = useState(list ? toLines(list.items) : "");
  const use = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setName(t.name); setTime(t.timeOfDay); setDue(t.due); setDays(t.days);
    setItems(t.items.map((i) => (i.perHorse ? `${i.label} *` : i.label)).join("\n"));
  };
  return (
    <>
      {list && <input type="hidden" name="id" value={list.id} />}
      {!list && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Start from a ready-made round</legend>
          <div className="flex flex-wrap gap-2">{TEMPLATES.map((t) => <Button key={t.id} size="sm" onClick={() => use(t.id)} title={t.about}>{t.name}</Button>)}</div>
        </fieldset>
      )}
      <Field label="Name" htmlFor="cl-name"><TextInput id="cl-name" name="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Morning rounds" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="When" htmlFor="cl-time">
          <Select id="cl-time" name="time" value={time} onChange={(e) => { setTime(e.target.value); if (ROUND_DEFAULT_DUE[e.target.value] && !list) setDue(ROUND_DEFAULT_DUE[e.target.value]); }}>
            {Object.entries(TIME_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Done by" htmlFor="cl-due" hint="Shows as missed after this"><TextInput id="cl-due" name="due" type="time" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      </div>
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-semibold">Days</legend>
        <div className="flex flex-wrap gap-2">
          {DAY_NAMES.map((d, i) => (
            <label key={d} className="inline-flex min-h-12 min-w-14 cursor-pointer items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-line px-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" name="days" value={i} checked={days.includes(i)} onChange={(e) => setDays(e.target.checked ? [...days, i] : days.filter((x) => x !== i))} className="h-5 w-5" />{d}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Things to check, one per line" htmlFor="cl-items" hint="Up to 60. End a line with a space and a star (*) to tick it for each horse. Ticks are saved by the words, so renaming an item starts it fresh.">
        <TextArea id="cl-items" name="items" required rows={7} value={items} onChange={(e) => setItems(e.target.value)} placeholder={"Water\nLook every horse over *\nTurnout"} />
      </Field>
    </>
  );
}
