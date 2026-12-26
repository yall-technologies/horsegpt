import { Badge, ErrorState } from "@core/ui";
import { listPartnerKeys } from "../server/read-partner-keys";
import { listSwitches } from "../server/read-studio";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { setPartnerKeyAction } from "../services/set-partner-key-action";
import { setSwitchAction } from "../services/set-switch-action";
import { StudioReasonForm } from "./studio-reason-form";

const ALL = "partner_api_on";

/** Stop every outside app at once, or one key. */
export async function PartnerAccess() {
  await requireStudioAdmin();
  const [sw, keys] = await Promise.all([listSwitches(), listPartnerKeys()]);
  const all = sw.rows.find((r) => r.key === ALL);
  return (
    <section aria-labelledby="partners-h" className="mb-8 grid gap-4">
      <h2 id="partners-h">Partner access</h2>
      {!all ? <ErrorState title="The partner switch didn&rsquo;t load" body="With no switch, partner apps are kept out. Reload to try again." /> : (
        <div className="grid gap-3 rounded-[12px] border border-line p-4">
          <p className="flex flex-wrap items-center gap-2 font-semibold">All partner apps <Badge tone={all.enabled ? "ok" : "danger"}>{all.enabled ? "Allowed" : "Stopped"}</Badge></p>
          <p className="text-[15px] text-muted">{all.description}</p>
          <StudioReasonForm action={setSwitchAction} hidden={{ key: ALL, enabled: String(!all.enabled) }} submit={all.enabled ? "Stop all partner apps" : "Allow partner apps"} />
        </div>
      )}
      {keys.state !== "ok" ? <ErrorState title="Partner keys didn&rsquo;t load" body="Reload to try again." />
        : keys.rows.length === 0 ? <p className="text-muted">No partner has a key yet.</p>
        : (
          <ul className="grid gap-3">
            {keys.rows.map((k) => (
              <li key={k.id} className="grid gap-3 rounded-[12px] border border-line p-4">
                <p className="long-text flex flex-wrap items-center gap-2 font-semibold">{k.label} <Badge tone={k.enabled ? "ok" : "danger"}>{k.enabled ? "Working" : "Stopped"}</Badge></p>
                <StudioReasonForm action={setPartnerKeyAction} hidden={{ key: k.id, enabled: String(!k.enabled) }} submit={k.enabled ? "Stop this key" : "Let this key back in"} />
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
