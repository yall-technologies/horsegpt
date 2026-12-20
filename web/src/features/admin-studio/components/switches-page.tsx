import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listSwitches } from "../server/read-studio";
import { setSwitchAction } from "../services/set-switch-action";
import { StudioReasonForm } from "./studio-reason-form";
import { isGuardSwitch } from "../domain/locks";

export const switchesMetadata: Metadata = { title: "Switches" };

export async function SwitchesPage() {
  await requireStudioAdmin();
  const sw = await listSwitches();
  return (
    <>
      <PageHeader title="Switches" sub="Build guards are the lock switches. Product switches stay on the same feature_flags rows." />
      {sw.state === "error" ? <ErrorState title="Switches didn&rsquo;t load" body="Reload the page to try again." />
        : sw.state === "missing" ? <EmptyState icon="clock" title="Switches aren&rsquo;t switched on yet" body="feature_flags is the switch home." />
        : (
          <>
            <SwitchGroup title="Build guards" rows={sw.rows.filter((r) => isGuardSwitch(r.key))} />
            <SwitchGroup title="Product switches" rows={sw.rows.filter((r) => !isGuardSwitch(r.key))} />
          </>
        )}
    </>
  );
}

function SwitchGroup({ title, rows }: { title: string; rows: { key: string; enabled: boolean; description: string }[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="mb-6">
      <h2 className="mb-3">{title}</h2>
      <ul className="grid gap-4">
        {rows.map((r) => (
          <li key={r.key} className="rounded-[12px] border border-line p-4">
            <p className="font-semibold">{r.key} · {r.enabled ? "On" : "Off"}</p>
            <p className="mt-1 text-[15px] text-muted">{r.description}</p>
            <div className="mt-3">
              <StudioReasonForm action={setSwitchAction} hidden={{ key: r.key, enabled: r.enabled ? "false" : "true" }}
                submit={r.enabled ? "Turn off" : "Turn on"} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
