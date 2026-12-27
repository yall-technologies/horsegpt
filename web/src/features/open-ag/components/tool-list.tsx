import { ErrorState } from "@core/ui/error-state";
import { listOpenAgTools } from "../server/read-open-ag";

/** Admin Studio only: the read tools other programs can be given, and which are on. */
export async function ToolList() {
  const tools = await listOpenAgTools();
  return (
    <section className="grid gap-3" aria-labelledby="tools"><h2 id="tools">MCP tools</h2>
      {tools.state === "error" ? <ErrorState title="MCP tools didn't load" body="Reload the page to try again." /> : tools.rows.length === 0 ? <p className="text-muted">No MCP tools are set up.</p>
        : <ul className="grid gap-2">{tools.rows.map((t) => <li key={t.id} className="rounded-[12px] border border-line p-3 long-text">{t.mcp_name} · {t.enabled ? "On" : "Off"}</li>)}</ul>}
    </section>
  );
}
