import { myHorsesHealthAction } from "../../actions/health-action";
import { numberWords, stateWord, type HealthRow } from "../../domain/health-words";

const PER = [["hour", "Each hour"], ["day", "Each day"], ["week", "Each week"]] as const;

// Every My Horses measurement: today's number and state, with its alert line and how often it checks (editable).
export function HealthTable({ rows }: { rows: HealthRow[] }) {
  return (
    <section aria-labelledby="all-h" className="grid gap-2">
      <h2 id="all-h">All {rows.length} measurements</h2>
      <ul className="grid gap-2">
        {rows.map((r) => (
          <li key={r.measure} className="grid gap-2 rounded-[12px] border border-line bg-card px-3 py-3">
            <p className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{r.label}</span>
              <span className="tabular-nums">{numberWords(r.today, r.unit)} · {stateWord(r.state)}{r.stop_ship ? " · Stop-ship" : ""}</span>
            </p>
            {r.how === "tracked" && r.today == null && <p className="text-[14px] text-muted">Counted by the screens as people use them.</p>}
            <form action={myHorsesHealthAction} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="tool" value="rule" /><input type="hidden" name="measure" value={r.measure} />
              <div className="grid gap-1"><label htmlFor={`t-${r.measure}`}>Target</label><input id={`t-${r.measure}`} name="target" defaultValue={r.target ?? ""} maxLength={120} className="input min-h-11" /></div>
              <div className="grid gap-1"><label htmlFor={`o-${r.measure}`}>Alert over</label><input id={`o-${r.measure}`} name="alert_over" type="number" step="any" min={0} defaultValue={r.alert_over ?? ""} className="input min-h-11 w-28" /></div>
              <div className="grid gap-1"><label htmlFor={`p-${r.measure}`}>Checks</label>
                <select id={`p-${r.measure}`} name="per" defaultValue={r.per ?? "day"} className="input min-h-11">{PER.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="active" defaultChecked={r.active ?? false} className="h-5 w-5" />Alerts on</label>
              <button type="submit" className="btn btn-secondary min-h-11">Save</button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
