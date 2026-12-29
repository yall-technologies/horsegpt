import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { PageHeader } from "@core/ui/page-header";
import { dateRange } from "@/lib/events-core";
import { adminRules, adminTemplates } from "../data/admin-read";
import { requireProducerStaff } from "../data/admin-staff";
import { AdminRuleForm } from "./admin-rule-form";
import { AdminTemplateForm } from "./admin-template-form";
import { cardClass, Line, linkClass, Section, summaryClass } from "./section";

export const producerAdminMetadata: Metadata = { title: "Producer office" };

const FAILED = "This didn't load. Refresh the page.";

/** Staff: the payout rules and class lists producers start from. */
export async function ProducerAdminPage() {
  await requireProducerStaff();
  const [rules, templates] = await Promise.all([adminRules(), adminTemplates()]);
  const picks = rules.rows.map((r) => ({ key: r.key, name: r.name }));
  return (
    <div className="mx-auto grid max-w-[1000px] gap-7">
      <PageHeader title="Producer office" sub={<>Payout rules and class lists. Numbers and word lists are under <Link href="/admin/settings" className={linkClass}>Settings, Producer office</Link>.</>} />
      <Section id="rules" title="Payout rules">
        {rules.failed ? <Line>{FAILED}</Line> : !rules.rows.length ? <Line>No payout rules yet. Add the first one below.</Line> : (
          <ul className="grid gap-2">{rules.rows.map((r) => (
            <li key={r.id} className={cardClass}>
              <h3 className="flex flex-wrap items-center gap-2 text-[17px]">{r.name}<Badge tone={r.active ? "ok" : "neutral"}>{r.active ? "In use" : "Off"}</Badge></h3>
              <p className="text-[15px] text-muted">
                {r.association ?? "No association"}
                {r.source_url && <> · <a href={r.source_url} className={linkClass} target="_blank" rel="noreferrer">Source<span className="sr-only"> for {r.name}</span></a></>}
                {r.read_on && <> · Read on {dateRange(r.read_on, null)}</>}
              </p>
              <details>
                <summary className={summaryClass}>Change<span className="sr-only"> {r.name}</span></summary>
                <AdminRuleForm rule={r} />
              </details>
            </li>))}</ul>
        )}
        <details className={cardClass}><summary className={summaryClass}>Add a payout rule</summary><AdminRuleForm /></details>
      </Section>
      <Section id="lists" title="Class lists" sub="A producer can start an event with one of these.">
        {templates.failed ? <Line>{FAILED}</Line> : !templates.rows.length ? <Line>No class lists yet. Add the first one below.</Line> : (
          <ul className="grid gap-2">{templates.rows.map((t) => (
            <li key={t.id} className={cardClass}>
              <h3 className="flex flex-wrap items-center gap-2 text-[17px]">{t.name}<Badge tone={t.active ? "ok" : "neutral"}>{t.active ? "In use" : "Off"}</Badge></h3>
              <p className="text-[15px] text-muted">{t.classes.map((c) => c.name).join(", ") || "No classes"}</p>
              <details>
                <summary className={summaryClass}>Change<span className="sr-only"> {t.name}</span></summary>
                <AdminTemplateForm template={t} rules={picks} />
              </details>
            </li>))}</ul>
        )}
        <details className={cardClass}><summary className={summaryClass}>Add a class list</summary><AdminTemplateForm rules={picks} /></details>
      </Section>
    </div>
  );
}
