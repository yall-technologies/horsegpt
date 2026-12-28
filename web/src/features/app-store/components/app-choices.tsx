"use client";
import { Button } from "@core/ui/button";
import { useApps } from "./apps-context";

const TICK = "flex min-h-12 cursor-pointer items-center gap-3";

/** What a member can do with one app: pin it, hide it from their list, show it on their page. */
export function AppChoices({ appKey, name, canHide }: { appKey: string; name: string; canHide: boolean }) {
  const { appByKey, isPinned, togglePin, picks, setHidden, setOnPage, note } = useApps();
  const app = appByKey(appKey);
  if (!app) return null;
  const on = isPinned(appKey);
  return (
    <section aria-label={`Your choices for ${name}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
      {app.pinnable && <Button size="sm" icon="star" className="mb-1 justify-self-start" aria-pressed={on} onClick={() => togglePin(appKey)}>{on ? "Take off my pins" : "Pin it"}</Button>}
      {note && <p role="alert" className="notice">{note}</p>}
      <label className={TICK}>
        <input type="checkbox" className="h-6 w-6 shrink-0" checked={picks.onPage.includes(appKey)} onChange={(e) => setOnPage(appKey, e.target.checked)} />
        Show it on my page
      </label>
      {canHide && (
        <label className={TICK}>
          <input type="checkbox" className="h-6 w-6 shrink-0" checked={picks.hidden.includes(appKey)} onChange={(e) => setHidden(appKey, e.target.checked)} />
          Leave it out of my Apps list
        </label>
      )}
    </section>
  );
}
