import { listClaimQueue, listLayer8c, listRoles, listSettingDefinitions, listWebhookDead, spineCatalog } from "../server/read-controls";
import { retryWebhookAction } from "../services/retry-webhook-action";
import { StudioReasonForm } from "./studio-reason-form";

export async function ControlsPanel({ q }: { q: string }) {
  const [defs, claims, hooks, roles, layer] = await Promise.all([
    listSettingDefinitions(), listClaimQueue(), listWebhookDead(), listRoles(), listLayer8c(),
  ]);
  const catalog = spineCatalog();
  const needle = q.trim().toLowerCase();
  const rows = defs.rows.filter((r) => !needle || `${r.key} ${r.label} ${r.category}`.toLowerCase().includes(needle));
  return (
    <div className="grid gap-8">
      <p className="text-[14px] text-muted">{catalog.tables.length} spine tables · {catalog.rpcs.length} spine RPCs</p>
      <section>
        <h2>Rules and controls</h2>
        <form className="my-3"><input className="input min-h-12" name="q" defaultValue={q} placeholder="Search settings" /></form>
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.key} className="rounded-[12px] border border-line p-4">
              <p className="font-semibold">{r.label}</p>
              <p className="text-[15px] text-muted">{r.help_text} · {r.value_type} · {r.risk_level}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Roles and permissions</h2>
        <ul className="grid gap-2">{roles.rows.map((r) => <li key={r.id}>{r.label} · {r.layer}</li>)}</ul>
      </section>
      <section>
        <h2>Layer 8C registers</h2>
        <ul className="grid gap-2">{layer.map((r) => <li key={r.table}>{r.table} · {r.count}</li>)}</ul>
      </section>
      <section>
        <h2>Claims and 3-way match</h2>
        {claims.rows.length === 0 ? <p className="text-muted">No claims waiting.</p>
          : <ul>{claims.rows.map((c) => <li key={c.id}>{c.match_kind} · {c.score} · {c.status}</li>)}</ul>}
      </section>
      <section>
        <h2>Webhook dead-letter queue</h2>
        {hooks.rows.length === 0 ? <p className="text-muted">No failed webhooks.</p>
          : hooks.rows.map((h) => (
            <div key={h.id} className="rounded-[12px] border border-line p-4">
              <p>{h.provider} · {h.event_id} · {h.status} · tries {h.attempts}</p>
              <StudioReasonForm action={retryWebhookAction} hidden={{ id: h.id }} submit="Retry" />
            </div>
          ))}
      </section>
    </div>
  );
}
