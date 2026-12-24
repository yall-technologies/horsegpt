import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { CancelReasons } from "@features/plans-billing/server";
import { Section } from "./bits";
import { listPlanLimits } from "../services/list-plan-limits";
import { PlanLimitsForm } from "./plan-limits-form";

export const planLimitsMetadata: Metadata = { title: "Plans" };

/** Admin Plans: each plan's AI limits and storage, changed here instead of in code. Every app feature stays free on every plan. */
export async function PlanLimitsPage() {
  const { rows, error } = await listPlanLimits();
  return (
    <>
      <PageHeader title="Plans" sub="Every app feature is free on every plan. Plans only change AI limits and storage. A change works from the next question and is saved in the audit log." />
      {error && <p role="alert" className="error-box">{error}</p>}
      {rows.map((r) => (
        <Section key={r.slug} id={`plan-${r.slug}`} title={r.active ? r.name : `${r.name} (off)`}>
          <div className="rounded-[12px] border border-line p-4"><PlanLimitsForm row={r} /></div>
        </Section>
      ))}
      <Section id="cancel-reasons" title="Why people cancelled"><CancelReasons /></Section>
    </>
  );
}
