"use client";
import type { AdminAppRow } from "../domain/admin-types";
import { NAME_STATUS } from "../domain/admin-words";

const PIN_PLACES = 40;
const TICK = "flex min-h-12 items-center gap-3";

/** Where the app shows, whether members can pin it, and how settled its name is. */
export function AdminAppChoices({ app }: { app: AdminAppRow }) {
  const staysListed = app.always_on && app.audience === "members";
  return (
    <>
      {staysListed ? <p className="notice">This app always stays in the Apps list.</p> : (
        <label className={TICK}>
          <input type="hidden" name="has_in_store" value="1" />
          <input type="checkbox" name="in_store" className="h-6 w-6 shrink-0" defaultChecked={app.in_store} />
          Show in the Apps list
        </label>
      )}
      <label className={TICK}>
        <input type="hidden" name="has_pinnable" value="1" />
        <input type="checkbox" name="pinnable" className="h-6 w-6 shrink-0" defaultChecked={app.pinnable} />
        Members can pin it
      </label>
      <label className="field"><span className="label">Starting pin place</span>
        <span className="hint">Members see these pinned until they change their own pins.</span>
        <select className="input" name="default_pin" defaultValue={app.default_pin ?? ""}>
          <option value="">None</option>
          {Array.from({ length: PIN_PLACES }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="field"><span className="label">Name status</span>
        <span className="hint">Only the Owner can mark a name approved, or take that back.</span>
        <select className="input" name="approval" defaultValue={app.approval}>
          {Object.entries(NAME_STATUS).map(([value, words]) => <option key={value} value={value}>{words}</option>)}
        </select>
      </label>
    </>
  );
}
