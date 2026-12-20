import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listRules } from "../server/read-studio";
import { setRuleAction } from "../services/set-rule-action";
import { StudioReasonForm } from "./studio-reason-form";

export const rulesMetadata: Metadata = { title: "Rules" };

export async function RulesPage() {
  await requireStudioAdmin();
  const rules = await listRules();
  return (
    <>
      <PageHeader title="Rules" sub="Guard modes live as system_settings rows: block, warn or off. Checks read the row." />
      {rules.state === "error" ? <ErrorState title="Rules didn&rsquo;t load" body="Reload the page to try again." />
        : rules.state === "missing" || rules.rows.length === 0
          ? <EmptyState icon="clock" title="Rules aren&rsquo;t switched on yet" body="The held change file adds the rule mode rows." />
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
    </>
  );
}
