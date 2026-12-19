import { notifyLevelAction } from "../actions/notify-level-action";
import type { NotifyLevel } from "../domain/notify-level";

const LABEL: Record<NotifyLevel, string> = { all: "Every message", mentions: "Only when I'm mentioned", none: "No alerts" };

// Alerts for this conversation, saved on tap.
export function AlertLevelForm({ threadId, level }: { threadId: string; level: NotifyLevel }) {
  return (
    <form action={notifyLevelAction} className="flex flex-wrap items-center gap-2 text-[14.5px]">
      <input type="hidden" name="thread" value={threadId} />
      <label htmlFor={`alerts-${threadId}`} className="font-semibold">Alerts</label>
      <select id={`alerts-${threadId}`} name="level" defaultValue={level} className="input min-h-11 w-auto">
        {(Object.keys(LABEL) as NotifyLevel[]).map((l) => <option key={l} value={l}>{LABEL[l]}</option>)}
      </select>
      <button type="submit" className="btn btn-secondary min-h-11">Save</button>
    </form>
  );
}
