import type { Metadata } from "next";
import { EntityChip, EntityShell, PageHeader, ReportBlock } from "@core/ui";
import { bear1989Bug, publicBadge } from "../domain/match-veto";
import { countMoneyOnce } from "../domain/money-once";
import { simulateSidepotEarnings } from "../domain/earn-sim";
import { confirmResult } from "../domain/verify-layer";
import { STATBOOK_LIMITS } from "../config/statbook-limits";

export const statBookMetadata: Metadata = { title: "StatBook" };

const HORSE = "11111111-1111-4111-8111-111111111111";
const MAX_AGE = 30;
const SUGGEST_SCORE = 91;
const MONEY = 25000;
const PLACE = 1;
const AS_OF_YEAR = 2026;

export function StatBookPage() {
  const veto = bear1989Bug(
    { name: "Bear", foalYear: 1989, sire: "Docs Oak", dam: null, registered: true, competeYear: 1994 },
    { name: "Bear", foalYear: 2018, sire: "Frenchmans Guy", dam: null, registered: false, competeYear: 2024 },
    MAX_AGE,
  );
  const once = countMoneyOnce([
    { horseUuid: HORSE, resultOn: "2025-06-01", showLabel: "Red River", roundLabel: "1", place: PLACE, moneyCents: MONEY },
    { horseUuid: HORSE, resultOn: "2025-06-01", showLabel: "Red River", roundLabel: "1", place: PLACE, moneyCents: MONEY },
  ]);
  const sim = simulateSidepotEarnings(once.kept, AS_OF_YEAR, STATBOOK_LIMITS.simulatorYears);
  const badge = publicBadge(SUGGEST_SCORE, STATBOOK_LIMITS.autoLinkMin);
  const layer = confirmResult("member_upload", "rider");
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PageHeader title="StatBook" sub="Pocket rules, money once, and unclaimed producer pages." />
      <EntityShell entityType="animal" entityUuid={HORSE} title="Bear" role="Horse" claimed={false} claimToken="lane2statclaim">
        <p className="text-[15px]">1989 Bear veto: {veto ? "blocked mixed records" : "open"}</p>
      </EntityShell>
      <EntityChip role="Producer" label="Red River producer" claimed={false} claimToken="lane2statclaim" />
      <p className="text-[15px]">Money once kept {once.kept.length} row, dropped {once.dropped}.</p>
      <p className="text-[15px]">3-year 4D/5D simulator from {sim.fromYear}: {sim.uniqueCents} cents.</p>
      <p className="text-[15px]">Public match badge: {badge}. Verify layer after rider confirm: {layer}.</p>
      <ReportBlock targetHref="/statbook" />
    </div>
  );
}
