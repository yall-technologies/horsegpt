import { Badge } from "@core/ui/badge";
import { adminSetMade } from "../actions/admin-set-made";
import { iconNamed } from "../config/looks";
import type { AdminMadeRow } from "../domain/admin-types";
import { APP_STATE_WORDS } from "../domain/admin-words";
import { AdminForm } from "./admin-form";
import { AdminStep } from "./admin-step";
import { AppIcon } from "./app-icon";

export function AdminMadeLive({ app }: { app: AdminMadeRow }) {
  const older = app.prior_version !== null;
  const paused = app.app_state === "paused";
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
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone={paused ? "warn" : "ok"}>{APP_STATE_WORDS[app.app_state]}</Badge>
        <span><span>Opened by</span> <span className="num">{app.used_by}</span></span>
      </p>
      {older && <p className="text-muted"><span>Newest version is open to</span> <span className="num">{app.rollout_pct}%</span> <span>of members. The rest have the one before.</span></p>}
      {older && (
        <AdminStep label="Change who gets the newest version">
          <AdminForm key={app.rollout_pct} action={adminSetMade} hidden={{ app: app.id, step: "rollout" }} submit="Save share">
            <label className="field"><span className="label">Percent of members (0 to 100)</span>
              <input className="input" type="number" name="pct" inputMode="numeric" min={0} max={100} step={1} required defaultValue={app.rollout_pct} />
            </label>
          </AdminForm>
        </AdminStep>
      )}
      {older && (
        <AdminStep label="Go back to the version before">
          <p className="notice">Everyone gets the version before. The maker is told and reads your reason.</p>
          <AdminForm action={adminSetMade} hidden={{ app: app.id, step: "go_back" }} submit="Go back" />
        </AdminStep>
      )}
      <AdminStep key={app.app_state} label={paused ? "Open it again" : "Pause it"}>
        {!paused && <p className="notice">Other members can&rsquo;t use it while it is paused. The maker is told and reads your reason.</p>}
        <AdminForm action={adminSetMade} hidden={{ app: app.id, step: paused ? "resume" : "pause" }} submit={paused ? "Open it again" : "Pause"} />
      </AdminStep>
      <AdminStep label="Remove it" danger>
        <p className="error-box">This takes the app out of Apps for everyone. The maker is told and reads your reason.</p>
        <AdminForm action={adminSetMade} hidden={{ app: app.id, step: "remove" }} submit="Yes, remove it" />
      </AdminStep>
    </li>
  );
}
