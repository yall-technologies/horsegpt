import Link from "next/link";
import { childConsents } from "../services/child-consents";
import { childTrainingYes } from "../services/child-training-yes";
import { myChildren } from "../services/my-children";
import { setTrainingAction } from "../actions/set-training-action";
import { AddChildForm } from "./add-child-form";
import { ChildConsents } from "./child-consents";
import { ChildSettings } from "./child-settings";
import { Card, ErrorState, PageHeader } from "@core/ui";
import { buttonClass } from "@core/ui/button";

export async function KidsPage() {
  const [kids, yes, consents] = await Promise.all([myChildren(), childTrainingYes(), childConsents()]);
  const active = kids.rows.filter((k) => !k.moved_at);
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href="/parent" className="inline-flex min-h-11 items-center">Back to my kids</Link></p>
      <PageHeader title="Child riders" sub="Children you run an account for. Their rider page shows initials only." />
      <section aria-labelledby="list" className="mb-6 grid gap-3">
        <h2 id="list">Your child riders</h2>
        {kids.state === "error" ? <ErrorState title="Your child riders didn't load" body="Reload the page to try again." />
          : active.length === 0 ? <p className="text-muted">None yet. Add one below.</p>
          : (
            <ul className="grid gap-2">
              {active.map((k) => {
                const on = yes.has(k.child_id);
                return (
                  <li key={k.child_id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
                    <span className="font-semibold">{k.first_name} {k.last_name}</span>
                    <span className="text-[15px]">AI training: <strong>{on ? "Yes" : "No"}</strong></span>
                    <form action={setTrainingAction}>
                      <input type="hidden" name="child" value={k.child_id} />
                      <input type="hidden" name="yes" value={on ? "no" : "yes"} />
                      <button className={buttonClass("secondary", "md")}>{on ? "Turn AI training off" : "Turn AI training on"}</button>
                    </form>
                    <ChildConsents rows={consents.rows.filter((c) => c.child_id === k.child_id)} />
                    <ChildSettings child={k} />
                  </li>
                );
              })}
            </ul>
          )}
      </section>
      <section aria-labelledby="add" className="grid gap-3">
        <h2 id="add">Add a child rider</h2>
        <Card><AddChildForm /></Card>
      </section>
    </div>
  );
}
