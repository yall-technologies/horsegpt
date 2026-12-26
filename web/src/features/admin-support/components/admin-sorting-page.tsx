import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { ruleWords } from "../domain/desk-rule";
import { requireAdmin } from "../server/admin";
import { TOPIC_LABEL } from "../server/support";
import { sortRules, staffList } from "../server/support-desk";
import { NotOnYet } from "./bits";
import { SortRuleForm } from "./sort-rule-form";

export const adminSortingMetadata: Metadata = { title: "Ticket sorting" };

export async function AdminSorting() {
  await requireAdmin();
  const [rules, staff] = await Promise.all([sortRules(), staffList()]);
  const missing = rules.state === "missing";
  const broken = rules.state === "error" || staff.state !== "ok";
  return (
    <>
      <p className="mb-2"><Link href="/admin/support" className="inline-flex min-h-11 items-center">Back to support</Link></p>
      <PageHeader title="Ticket sorting" sub="These rules look at each new ticket and set how urgent it is, its labels and who gets it." />
      {missing ? <NotOnYet what="Ticket sorting" />
        : broken ? <ErrorState title="The rules didn't load" body="Reload the page to try again." />
        : (
          <>
            <details className="mb-4 rounded-[16px] border border-line bg-side px-4">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">Add a rule</summary>
              <div className="pb-4"><SortRuleForm staff={staff.rows} /></div>
            </details>
            {rules.rows.length === 0 ? <EmptyState icon="chat" title="No rules yet" body="New tickets come in at normal urgency and given to nobody. Add a rule to sort them." />
              : (
                <ol className="grid gap-3" aria-label="Rules, in the order they run">
                  {rules.rows.map((r) => {
                    const say = ruleWords(r, (code) => TOPIC_LABEL[code] ?? "Something else");
                    return (
                      <li key={r.id}>
                        <Card className="grid gap-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h2 className="min-w-0 text-[17px] long-text">{r.name}</h2>
                            <Badge tone={r.active ? "ok" : "neutral"}>{r.active ? "On" : "Off"}</Badge>
                          </div>
                          <p className="text-[15px] long-text">{say.when}: {say.then}.</p>
                          <details>
                            <summary className="min-h-11 cursor-pointer py-3 font-semibold">Change this rule</summary>
                            <SortRuleForm rule={r} staff={staff.rows} />
                          </details>
                        </Card>
                      </li>
                    );
                  })}
                </ol>
              )}
          </>
        )}
    </>
  );
}
