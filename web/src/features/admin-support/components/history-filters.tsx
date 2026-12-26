import { Button, ButtonLink } from "@core/ui";
import { ACTION_KINDS } from "../domain/history-words";
import type { HistoryFilter } from "../server/history";

const INPUT = "input min-h-12";

export function HistoryFilters({ f, staff }: { f: HistoryFilter; staff: { user_id: string; name: string }[] }) {
  return (
    <form action="/admin/audit" method="get" className="mb-5 grid gap-3 sm:grid-cols-2">
      <div className="field sm:col-span-2">
        <label htmlFor="q">Search words</label>
        <input id="q" name="q" type="search" defaultValue={f.q} maxLength={80} className={INPUT} />
      </div>
      <div className="field">
        <label htmlFor="who">Who did it</label>
        <select id="who" name="who" defaultValue={f.who} className={INPUT}>
          <option value="">Anyone</option>
          {staff.map((s) => <option key={s.user_id} value={s.user_id}>{s.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="kind">Kind of action</label>
        <select id="kind" name="kind" defaultValue={f.kind} className={INPUT}>
          <option value="">Everything</option>
          {ACTION_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="from">From day</label>
        <input id="from" name="from" type="date" defaultValue={f.from} className={INPUT} />
      </div>
      <div className="field">
        <label htmlFor="to">To day</label>
        <input id="to" name="to" type="date" defaultValue={f.to} className={INPUT} />
      </div>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" variant="primary" icon="search">Search</Button>
        <ButtonLink href="/admin/audit">Clear</ButtonLink>
      </div>
    </form>
  );
}
