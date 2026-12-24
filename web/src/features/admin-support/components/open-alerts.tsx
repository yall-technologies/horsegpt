import { listOpenAlerts } from "../services/list-open-alerts";
import { AlertDone } from "./alert-done";
import { Section, when } from "./bits";

/** Alerts waiting for an admin, on the Overview. Nothing shows when there are none. */
export async function OpenAlerts() {
  const { rows, state } = await listOpenAlerts();
  if (state === "ok" && rows.length === 0) return null;
  return (
    <Section id="alerts" title="Alerts">
      {state !== "ok" ? <p role="alert" className="error-box">Alerts couldn&rsquo;t load.</p> : (
        <ul className="grid gap-3">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-line bg-card p-4">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-semibold">{a.message}</p>
                <p className="text-[14px] text-muted">{when(a.created_at)}</p>
              </div>
              <AlertDone id={a.id} what={a.message} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
