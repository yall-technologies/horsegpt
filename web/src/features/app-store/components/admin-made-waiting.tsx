import { adminDecideMade } from "../actions/admin-decide-made";
import { iconNamed } from "../config/looks";
import type { AdminMadeRow } from "../domain/admin-types";
import { AdminForm } from "./admin-form";
import { AdminPartsReadout } from "./admin-parts-readout";
import { AdminStep } from "./admin-step";
import { AppIcon } from "./app-icon";

const ALL = 100;

export function AdminMadeWaiting({ app }: { app: AdminMadeRow }) {
  const paused = app.app_state === "paused";
  const change = app.live_version !== null && !paused;
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex items-start gap-3">
        <AppIcon icon={iconNamed(app.icon)} tone={app.tone} />
        <div className="long-text min-w-0">
          <h3>{app.name}</h3>
          <p className="text-muted">{app.tagline}</p>
        </div>
      </div>
      <p><span>Made by</span> <span className="font-semibold">{app.maker ?? "a member"}</span></p>
      <p className="text-muted">{paused ? "A change to an app staff paused." : change ? "A change to an app that is already shared." : "A new app."} <span>{app.category}</span></p>
      <p className="long-text whitespace-pre-wrap">{app.description}</p>
      {app.what_changed && <p className="notice long-text"><span className="font-semibold">What changed:</span> <span>{app.what_changed}</span></p>}
      <AdminPartsReadout blocks={app.blocks} />
      {app.needs_other ? <p className="notice">You made this app. Somebody else on staff has to pass it.</p> : (
        <AdminStep label="Pass it">
          <AdminForm action={adminDecideMade} hidden={{ version: app.version_id, mark: app.mark, pass: "true" }} submit="Pass">
            {change ? (
              <label className="field"><span className="label">Percent of members to start with (1 to 100)</span>
                <span className="hint">The rest keep the version before.</span>
                <input className="input" type="number" name="pct" inputMode="numeric" min={1} max={100} step={1} required defaultValue={ALL} />
              </label>
            ) : <p className="text-muted">{paused ? "Passing it opens the app again, for every member." : "A new app goes to every member."}</p>}
          </AdminForm>
        </AdminStep>
      )}
      <AdminStep label="Send it back">
        <p className="notice">The maker reads your reason. Say what to change.</p>
        <AdminForm action={adminDecideMade} hidden={{ version: app.version_id, mark: app.mark, pass: "false" }} submit="Send back" />
      </AdminStep>
    </li>
  );
}
