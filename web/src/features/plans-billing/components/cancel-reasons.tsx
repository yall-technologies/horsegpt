import "server-only";
import { getCancelReasons } from "../services/get-cancel-reasons";
import { REASON_WORDS } from "../domain/plan-change";

/** Admin, Plans: why people cancelled in the last year, with their newest notes. */
export async function CancelReasons() {
  const { rows, error } = await getCancelReasons();
  if (error) return <p role="alert" className="error-box">{error}</p>;
  if (rows.length === 0) return <p>Nobody has cancelled a plan in the last year.</p>;
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.reason} className="grid gap-1 rounded-[12px] border border-line p-3">
          <span className="flex justify-between gap-3 font-bold"><span>{REASON_WORDS[r.reason] ?? "No reason given"}</span><span className="tabular-nums">{r.people}</span></span>
          {r.notes.map((n, i) => <span key={i} className="long-text text-[15px] text-muted">{n}</span>)}
        </li>
      ))}
    </ul>
  );
}
