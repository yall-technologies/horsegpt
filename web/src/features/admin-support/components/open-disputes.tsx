import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { Card, ErrorState } from "@core/ui";
import { SETTLED_HOW } from "../domain/dispute-how";
import { listOpenDisputes } from "../server/open-disputes";
import { settleDisputeAction } from "../services/settle-dispute-action";

/** Horses whose people are frozen by an ownership dispute, each with the reason given and a way to settle it. */
export async function OpenDisputes() {
  const { rows, state } = await listOpenDisputes();
  return (
    <section aria-labelledby="disputes-h" className="mb-6 grid gap-3">
      <h2 id="disputes-h">Ownership disputes</h2>
      {state !== "ok" ? <ErrorState title="Disputes can't be read right now" body="Reload to try again. Nothing was changed." />
        : !rows.length ? <p className="text-muted">No open disputes.</p>
        : (
          <ul className="grid gap-3">
            {rows.map((d) => (
              <li key={d.id}>
                <Card className="grid gap-2">
                  <p><Link href={`/horses/a-${d.animal_id}/people`} className="font-semibold underline">{d.horse ?? "A private horse"}</Link></p>
                  <p>Opened by {d.member_no ? <Link href={`/members/${d.member_no}`} className="underline">{d.member}</Link> : "a member"} · {new Date(d.created_at).toLocaleString("en-US", { timeZone: "America/Denver" })} MT</p>
                  <p className="long-text">They wrote: &ldquo;{d.reason}&rdquo;</p>
                  <ActionForm action={settleDisputeAction} submit="Settle" variant="secondary" hidden={{ dispute: d.id }}>
                    <label className="grid gap-1" htmlFor={`how-${d.id}`}><span className="text-[14.5px] font-semibold">What decided it</span>
                      <select id={`how-${d.id}`} name="how" required defaultValue="" className="input min-h-12">
                        <option value="" disabled>Pick one</option>
                        {Object.entries(SETTLED_HOW).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                      </select></label>
                    <p className="text-[14.5px] text-muted">Settling lets the horse&rsquo;s people be changed again. It does not move ownership by itself.</p>
                  </ActionForm>
                </Card>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
