"use client";
import { DynamicFields, EntityShell } from "@core/ui";
import { Button } from "@core/ui/button";
import { attachPapers, multiHorseCart, type CartHorse } from "../domain/entry-cart";
import { DEMO_HORSE, DEMO_ORG } from "../data/demo-graph";

const DEMO_CART: CartHorse[] = [
  { horseUuid: DEMO_HORSE, classLabel: "Open 4D", sidepot: "Youth", stallLabel: "A12", rvSpot: "RV-3" },
  { horseUuid: "66666666-6666-4666-8666-666666666666", classLabel: "Open 4D", sidepot: null, stallLabel: "A13", rvSpot: null },
];

export function EntryForm() {
  const papers = attachPapers(DEMO_HORSE, DEMO_ORG);
  const cart = multiHorseCart(DEMO_CART);
  return (
    <EntityShell entityType="entry_run_result" entityUuid={DEMO_HORSE} scopeOrgUuid={DEMO_ORG} title="Bear" role="Horse" claimed={false} claimToken="lane2showdayclaimtoken">
      <p className="text-[15px] text-muted">Multi-horse cart: {cart.count} horses, {cart.sidepots} sidepot, {cart.stalls} stalls, {cart.rv} RV spots.</p>
      <ul className="grid gap-2">
        {papers.map((paper) => (
          <li key={paper.kind} className="text-[15px]">{paper.kind}: {paper.status}</li>
        ))}
      </ul>
      <DynamicFields entityType="entry_run_result" entityUuid={DEMO_HORSE} scopeOrgUuid={DEMO_ORG} />
      <Button type="button">Save entry with Idempotency-Key</Button>
    </EntityShell>
  );
}
