import { ActionForm } from "@/components/community/action-form";
import { Button } from "@core/ui";
import { removeUsdotAction } from "../actions/remove-usdot";
import { saveUsdotAction } from "../actions/save-usdot";
import type { HaulerRecord } from "../server/hauler-records";
import { HaulerBadge } from "./hauler-badge";

/** Where a member who hauls adds their USDOT number, so their posts show the federal record. */
export function HaulerCard({ record }: { record?: HaulerRecord }) {
  return (
    <section aria-labelledby="usdot-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <h2 id="usdot-h" className="text-[20px]">Your hauling record</h2>
      {record?.proven && <HaulerBadge record={record} />}
      {record && !record.proven && <p>USDOT {record.usdot} ({record.legalName}) isn&rsquo;t showing on your posts. The phone or email on the federal record has to be one you confirmed here.</p>}
      {!record && <p className="text-muted">Haul for hire? Add your USDOT number and your posts show whether it&rsquo;s active and insured.</p>}
      <ActionForm action={saveUsdotAction} submit={record ? "Check again" : "Check it"} variant="secondary">
        <div className="field"><label htmlFor="usdot">USDOT number</label>
          <input id="usdot" name="usdot" className="input min-h-12" inputMode="numeric" autoComplete="off" required maxLength={20} defaultValue={record?.usdot} /></div>
      </ActionForm>
      {record && <form action={removeUsdotAction}><Button type="submit" size="sm" variant="ghost">Take it off my posts</Button></form>}
    </section>
  );
}
