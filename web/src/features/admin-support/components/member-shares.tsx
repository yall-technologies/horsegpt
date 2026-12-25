import Link from "next/link";
import { ErrorState } from "@core/ui";
import { memberShares } from "@/lib/data/staff-shares";
import { endShareAction } from "../services/end-share-action";
import { Section } from "./bits";
import { ReasonForm } from "./reason-form";

/** Horses a member owns part of. When their account is closed or banned they can't answer a sale or a share change, so staff can take the share off. */
export async function MemberShares({ userId, status }: { userId: string; status: string }) {
  const r = await memberShares(userId);
  const gone = status === "closed" || status === "banned";
  return (
    <Section id="shares" title="Horses they own part of" sub={gone ? "They can't sign in to answer, so a sale or a share change waits until you take their share off. If the account opens again, the share doesn't come back by itself."
      : status === "frozen" ? "They can't answer while the account is on hold. Restore it, or ban it, before their share can come off." : "They answer sales and share changes themselves."}>
      {r.state === "error" ? <ErrorState title="Their shares didn't load" body="Reload to try again." />
        : r.rows.length === 0 ? <p className="text-muted">None.</p>
        : (
          <ul className="grid gap-2">
            {r.rows.map((s) => (
              <li key={s.tie_id} className="grid gap-2 rounded-[12px] border border-line px-3 py-2 text-[15px]">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/horses/a-${s.animal_id}`} className="inline-flex min-h-11 items-center long-text">{s.horse}</Link>
                  <span className="tabular-nums">{s.share_pct == null ? "No share number" : `${Number(s.share_pct)}%`}</span>
                  {s.page_name && <span className="text-muted long-text">through {s.page_name}</span>}
                  {s.sale_waits && <span className="font-semibold">A sale is waiting</span>}
                </span>
                {gone && (
                  <ReasonForm action={endShareAction} hidden={{ tie: s.tie_id }} idPrefix={`share-${s.tie_id}`}
                    reasonHint={s.sale_waits ? "If nobody else has to answer, the waiting sale goes through." : "The other owners set the new shares after."}
                    buttons={[{ value: "end", label: "Take their share off", variant: "danger", confirm: "Tap again to take it off" }]} />
                )}
              </li>
            ))}
          </ul>
        )}
    </Section>
  );
}
