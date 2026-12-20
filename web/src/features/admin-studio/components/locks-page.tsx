import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { BUILD_RULES, LOCKED_PATHS } from "../domain/locks";

export const locksMetadata: Metadata = { title: "Locks" };

export async function LocksPage() {
  await requireStudioAdmin();
  return (
    <>
      <PageHeader title="Locks" sub="These files and rules bind every worker on this project. The admin page shows them. Hooks, gate.sh, and CI enforce them." />
      <h2 className="mb-3">Locked paths</h2>
      <ul className="mb-6 grid gap-2">
        {LOCKED_PATHS.map((path) => (
          <li key={path} className="rounded-[12px] border border-line p-4 font-semibold">{path}</li>
        ))}
      </ul>
      <h2 className="mb-3">Non-negotiable rules</h2>
      <ul className="grid gap-3">
        {BUILD_RULES.map((row) => (
          <li key={row.id} className="rounded-[12px] border border-line p-4">
            <p className="font-semibold">{row.id}</p>
            <p className="mt-1 text-[15px] text-muted">{row.rule}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
