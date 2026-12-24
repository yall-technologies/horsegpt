import { alertKind } from "../domain/alert-kinds";
import { listOpenAlerts } from "../services/list-open-alerts";
import { AlertDone } from "./alert-done";
import { Section, when } from "./bits";

/** Problems the app found by itself: errors that keep happening, failed payments and disputes. */
export async function OpenAlerts() {
  const { rows, state } = await listOpenAlerts();
  return (
    <Section id="problems" title="Problems the app found" sub="The same error many times is one line here. It comes back only if it starts again after you mark it done.">
      {state !== "ok" ? <p role="alert" className="error-box">This list didn&rsquo;t load. Reload the page.</p>
        : rows.length === 0 ? <p className="text-muted">Nothing is waiting.</p>
        : (
          <ul className="grid gap-3">
            {rows.map((a) => (
              <li key={a.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="grid min-w-0 gap-1">
                  <p className="font-semibold">{alertKind(a.kind)}</p>
                  <p className="break-words text-[15px]">{a.message}</p>
                  <p className="text-[14px] text-muted">Opened {when(a.created_at)}</p>
                </div>
                <AlertDone id={a.id} what={alertKind(a.kind)} />
              </li>
            ))}
          </ul>
        )}
    </Section>
  );
}
