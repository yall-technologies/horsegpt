import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listRules } from "../server/read-studio";
import { setRuleAction } from "../services/set-rule-action";
import { StudioReasonForm } from "./studio-reason-form";
import { ControlsPanel } from "./controls-panel";

export const rulesMetadata: Metadata = { title: "Rules" };

export async function RulesPage({ searchParams }: { searchParams?: Promise<{ q?: string }> }) {
  await requireStudioAdmin();
  const q = (await searchParams)?.q ?? "";
  const rules = await listRules();
  return (
    <>
      <PageHeader title="Rules" sub="What the build checks do, and the list of settings. Change a setting on Rules and settings." />
      {rules.state === "error" ? <ErrorState title="Rules didn't load" body="Reload the page to try again." />
        : rules.state === "missing" || rules.rows.length === 0
          ? <EmptyState icon="clock" title="Rules aren't switched on yet" body="The held change file adds the rule mode rows." />
        : (
          <ul className="grid gap-4">
            {rules.rows.map((r) => (
              <li key={r.key} className="rounded-[12px] border border-line p-4">
                <p className="font-semibold">{r.label ?? r.key} · {String(r.value).replaceAll('"', "")}</p>
                <p className="mt-1 text-[15px] text-muted">{r.description}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <StudioReasonForm action={setRuleAction} hidden={{ key: r.key, mode: "block" }} submit="Block" />
                  <StudioReasonForm action={setRuleAction} hidden={{ key: r.key, mode: "warn" }} submit="Warn" />
                  <StudioReasonForm action={setRuleAction} hidden={{ key: r.key, mode: "off" }} submit="Off" />
                </div>
              </li>
            ))}
          </ul>
        )}
      <div className="mt-8"><ControlsPanel q={q} /></div>
    </>
  );
}
