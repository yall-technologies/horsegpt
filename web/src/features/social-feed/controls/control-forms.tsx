"use client";
import { useActionState } from "react";
import { buttonClass } from "@core/ui";
import { CAP_WORD } from "../config/caps";
import { controlAction, type ControlState } from "./control-actions";

// Forms on the feed settings page (W33).
function Said({ s }: { s: ControlState }) {
  return s.error ? <p role="alert" className="basis-full text-[14.5px] text-error">{s.error}</p> : s.done ? <p role="status" className="basis-full text-[14.5px]">{s.done}</p> : null;
}

export function OneTap({ what, target, topic, label, danger }: { what: string; target?: string; topic?: string; label: string; danger?: boolean }) {
  const [s, run, pending] = useActionState<ControlState, FormData>(controlAction, {});
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="do" value={what} />
      {target && <input type="hidden" name="target" value={target} />}
      {topic && <input type="hidden" name="topic" value={topic} />}
      <button type="submit" disabled={pending} className={`inline-flex min-h-12 items-center rounded-[12px] px-3 font-semibold hover:bg-side ${danger ? "text-error" : ""}`}>{label}</button>
      <Said s={s} />
    </form>
  );
}

export function TopicForm({ days }: { days: number[] }) {
  const [s, run, pending] = useActionState<ControlState, FormData>(controlAction, {});
  return (
    <form action={run} className="grid gap-2 rounded-[14px] border border-line p-3">
      <input type="hidden" name="do" value="topic" />
      <label className="grid gap-1 font-semibold">Topic<input name="topic" required maxLength={CAP_WORD} placeholder="#futurity" className="input min-h-12" /></label>
      <fieldset className="flex flex-wrap gap-4"><legend className="sr-only">More or less</legend>
        <label className="flex min-h-12 items-center gap-2"><input type="radio" name="pref" value="more" defaultChecked className="size-5 accent-teal" />Show more</label>
        <label className="flex min-h-12 items-center gap-2"><input type="radio" name="pref" value="less" className="size-5 accent-teal" />Show less</label>
      </fieldset>
      <label className="grid gap-1 font-semibold">For how long
        <select name="days" defaultValue="" className="input min-h-12">
          <option value="">Until I change it</option>
          {days.map((d) => <option key={d} value={d}>{d === 1 ? "1 day" : `${d} days`}</option>)}
        </select>
      </label>
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>Save topic</button>
      <Said s={s} />
    </form>
  );
}

export function PinFeeds({ all, pinned }: { all: { key: string; label: string }[]; pinned: string[] }) {
  const [s, run, pending] = useActionState<ControlState, FormData>(controlAction, {});
  return (
    <form action={run} className="grid gap-1">
      <input type="hidden" name="do" value="pin_feeds" />
      {all.map((f) => (
        <label key={f.key} className="flex min-h-12 items-center gap-3">
          <input type="checkbox" name="feed" value={f.key} defaultChecked={pinned.includes(f.key)} className="size-5 accent-teal" />{f.label}
        </label>
      ))}
      <button type="submit" disabled={pending} className={buttonClass("secondary", "md", "justify-self-start")}>Save tab order</button>
      <Said s={s} />
    </form>
  );
}
