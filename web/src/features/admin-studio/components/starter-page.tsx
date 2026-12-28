import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { readStarterStatus } from "../server/read-starter";

export const starterMetadata: Metadata = { title: "Starter" };

const STEPS = [
  "Clone or download this git, then run python3 scripts/clone_starter.py TARGET --project NAME --schema SCHEMA --host HOST.",
  "The clone asks for Supabase, Vercel, AI, and MCP key names. Values go in .env.starter and are never printed.",
  "Open the admin builder portal on the admin host. This HorseGPT portal is https://admin.horsegpt.com.",
  "The owner db-apply pipeline builds the database. Clone never writes live.",
  "Rules live in system_settings. Switches live in feature_flags. Locks are hooks, gate.sh, and CI.",
  "Chat builds from saved asks. Markdown, skipped checks, and locked-file edits are refused.",
];

export async function StarterPage() {
  await requireStudioAdmin();
  const status = await readStarterStatus();
  return (
    <>
      <PageHeader title="Starter" sub="Clone, keys, portal, database, rules, and locks. Values never show here." />
      <ol className="mb-6 grid gap-2 pl-5">
        {STEPS.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        <Status label="Ask ledger" value={labelFor(status.asks)} />
        <Status label="Switches" value={labelFor(status.switches)} />
        <Status label="Rule modes" value={labelFor(status.rules)} />
      </section>
      <ul className="grid min-w-0 gap-3">
        {status.keys.map((row) => (
          <li key={row.name} className="long-text min-w-0 rounded-[12px] border border-line p-4">
            <p className="font-semibold">{row.name} · {stateWord(row.state)}</p>
            <p className="mt-1 text-[15px] text-muted">{row.group} · {row.why}</p>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-[15px] text-muted">
        AI accounts after launch live on the member-site admin at <a href="https://horsegpt.com/admin/ai-accounts">horsegpt.com/admin/ai-accounts</a>. MCP servers are names only until the owner attaches them.
      </p>
    </>
  );
}

function Status({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[16px] border border-line bg-card p-4">
      <p className="text-[14px] text-muted">{label}</p>
      <p className="mt-1 text-[22px] font-semibold text-ink">{value}</p>
    </div>
  );
}

function labelFor(state: "ok" | "missing" | "error"): string {
  if (state === "ok") return "Built";
  if (state === "missing") return "Not switched on yet";
  return "Didn't load";
}

function stateWord(state: "present" | "missing" | "pipeline"): string {
  if (state === "present") return "Present";
  if (state === "pipeline") return "Owner pipeline";
  return "Missing";
}
