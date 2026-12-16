"use client";
import { useMemo, useState, useTransition } from "react";
import { fantasyAction, scoreAction } from "@/app/(app)/community/actions";
import { BUDGET, PICKS, checkPicks } from "@/lib/fantasy";
import { buttonClass, cx, Icon } from "@/components/ui";

// One run's score box. Saves when you leave the box or press Enter; shows Saved at once, and the error if it failed.
export function ScoreBox({ classId, entryId, initial, locked, label }: { classId: string; entryId: string; initial: number | null; locked: boolean; label: string }) {
  const [value, setValue] = useState(initial == null ? "" : String(initial));
  const [saved, setSaved] = useState(initial == null ? "" : String(initial));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  const id = `score-${entryId}`;
  function save() {
    if (value.trim() === saved.trim()) return;
    setState("saving");
    setErr(null);
    start(async () => {
      const r = await scoreAction(classId, entryId, value);
      if (r.ok) { setSaved(value.trim()); setState("saved"); } else { setErr(r.error); setState("error"); }
    });
  }
  if (locked) return <span className="font-semibold">{initial == null ? "–" : initial}</span>;
  return (
    <span className="inline-grid gap-1">
      <label htmlFor={id} className="sr-only">Your score for {label}</label>
      <span className="flex items-center gap-2">
        <input id={id} inputMode="decimal" value={value} onChange={(e) => { setValue(e.target.value); setState("idle"); }}
          onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
          aria-invalid={state === "error"} aria-describedby={`${id}-s`} placeholder="Score" className="input w-24 text-center" />
        <span id={`${id}-s`} aria-live="polite" className={cx("min-w-14 text-[14px]", state === "error" ? "font-semibold text-error" : "text-muted")}>
          {state === "saving" ? "Saving…" : state === "saved" ? <span className="inline-flex items-center gap-1 text-ok"><Icon name="check" size={16} />Saved</span> : state === "error" ? "Not saved" : ""}
        </span>
      </span>
      {err && <span role="alert" className="text-[14px] font-semibold text-error">{err}</span>}
    </span>
  );
}

type Pick = { entry_id: string; class_name: string; horse_name: string | null; rider: string | null; cost: number; top3: number; picked: boolean };

/** Pick up to 5 runs within 100 points. The running total updates as you tap. */
export function FantasyPicker({ eventId, entries, locked }: { eventId: string; entries: Pick[]; locked: boolean }) {
  const [picks, setPicks] = useState<string[]>(entries.filter((e) => e.picked).map((e) => e.entry_id));
  const [savedPicks, setSavedPicks] = useState(picks);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const costs = useMemo(() => new Map(entries.map((e) => [e.entry_id, e.cost])), [entries]);
  const check = checkPicks(picks, costs);
  const spent = check.cost;
  const changed = picks.slice().sort().join() !== savedPicks.slice().sort().join();
  const byClass = useMemo(() => {
    const m = new Map<string, Pick[]>();
    for (const e of entries) m.set(e.class_name, [...(m.get(e.class_name) ?? []), e]);
    return [...m.entries()];
  }, [entries]);
  function toggle(id: string) {
    setMsg(null);
    setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }
  function save() {
    start(async () => {
      const r = await fantasyAction(eventId, picks, Object.fromEntries(costs));
      if (r.ok) { setSavedPicks(picks); setMsg({ ok: true, text: `Saved your stable: ${picks.length} ${picks.length === 1 ? "pick" : "picks"}, ${r.id} points.` }); }
      else setMsg({ ok: false, text: r.error });
    });
  }
  return (
    <div className="grid gap-4">
      <div className="sticky top-2 z-10 grid gap-2 rounded-[16px] border border-line bg-card p-4 shadow-sm md:top-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="text-[17px] font-bold" aria-live="polite">{picks.length} of {PICKS} picked · {spent} of {BUDGET} points</p>
          {!check.ok && picks.length > 0 && <p className="font-semibold text-error">{check.error}</p>}
        </div>
        <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-soft">
          <div className={cx("h-full rounded-full transition-[width] duration-300", spent > BUDGET ? "bg-error" : "bg-teal")} style={{ width: `${Math.min(100, spent)}%` }} />
        </div>
        {!locked && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={save} disabled={pending || !check.ok || !changed} className={buttonClass("primary", "md")}>
              {pending ? "Saving…" : "Save my stable"}
            </button>
            {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-ok font-semibold" : "font-semibold text-error"}>{msg.text}</p>}
          </div>
        )}
      </div>
      {byClass.map(([cls, list]) => (
        <fieldset key={cls} className="grid gap-2" disabled={locked}>
          <legend className="mb-1.5 text-[17px] font-bold">{cls}</legend>
          <ul className="grid gap-2 md:grid-cols-2">
            {list.map((e) => {
              const on = picks.includes(e.entry_id);
              return (
                <li key={e.entry_id}>
                  <label className={cx("flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] px-3 py-2",
                    on ? "border-teal bg-teal-soft" : "border-line bg-card hover:bg-soft", locked && "cursor-default")}>
                    <input type="checkbox" checked={on} onChange={() => toggle(e.entry_id)} className="h-5 w-5 shrink-0 accent-[var(--color-teal)]" />
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate font-semibold">{e.horse_name ?? "Horse"}</span>
                      <span className="truncate text-[14.5px] text-muted">{e.rider ?? "Rider"}{e.top3 ? ` · ${e.top3} top-3 this year` : ""}</span>
                    </span>
                    <span className="shrink-0 rounded-[10px] border border-line bg-side px-2 py-0.5 text-[14px] font-semibold">{e.cost} pts</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}
