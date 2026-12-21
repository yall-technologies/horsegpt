import type { Metadata } from "next";
import { EntityChip, EntityShell, PageHeader, ReportBlock } from "@core/ui";
import { bear1989Bug, memberFirstOpen, publicBadge } from "../domain/match-veto";
import { countMoneyOnce } from "../domain/money-once";
import { simulateSidepotEarnings } from "../domain/earn-sim";
import { confirmResult, flagOrAppeal, nonRegisteredMatch } from "../domain/verify-layer";
import { STATBOOK_LIMITS } from "../config/statbook-limits";
import { coverageFor, holdBucket } from "../domain/coverage-hold";
import { equistatCascade } from "../domain/equistat-cascade";
import { lookupBarnName, oneMatchScore, rememberName, undoName } from "../domain/name-memory";
import { dedupeCrossOrg, moneyCountInvariant } from "../domain/run-dedupe";
import { activeEdge, closePriorEdge } from "../domain/temporal-edge";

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
  const names = rememberName([], { scopeId: HORSE, horseUuid: HORSE, alias: "Bear", aliasKind: "barn", score: SUGGEST_SCORE });
  const barn = lookupBarnName(names, HORSE, "Bear");
  const score = oneMatchScore([SUGGEST_SCORE]);
  const undone = undoName(names, "Bear", HORSE);
  const cover = coverageFor([{ associationKey: "wpra", seasonKey: "2026", coverageStatus: "partial" }], "wpra", "2026");
  const held = holdBucket([{ displayName: "Bear", nameKey: "bear", town: null }]);
  const cascade = equistatCascade({
    horseUuid: HORSE, showTitle: "Red River", producerLabel: "Red River producer",
    resultOn: "2025-06-01", place: PLACE, moneyCents: MONEY, roundLabel: "1",
  }, []);
  const runs = dedupeCrossOrg([
    { horseUuid: HORSE, runOn: "2025-06-01", timeMs: MONEY, nameKey: "bear", orgKey: "wpra", moneyCents: MONEY },
    { horseUuid: HORSE, runOn: "2025-06-01", timeMs: MONEY, nameKey: "bear", orgKey: "equi_stat", moneyCents: MONEY },
  ]);
  const edges = closePriorEdge(
    [{ fromUuid: HORSE, relationType: "ridden_by", toUuid: HORSE, validTo: null, isActive: true }],
    HORSE, "ridden_by", "2026-06-13T12:00:00.000Z",
  );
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
      <p className="text-[15px]">Name memory {barn?.alias ?? "none"} score {score}; undo left {undone.length}. Member window open: {memberFirstOpen(SUGGEST_SCORE, STATBOOK_LIMITS.confirmHours, STATBOOK_LIMITS.autoLinkMin) ? "yes" : "no"}.</p>
      <p className="text-[15px]">Coverage {cover?.coverageStatus ?? "none"}; holding {held.length}. Cascade money once: {cascade.moneyOnce ? "yes" : "no"}.</p>
      <p className="text-[15px]">Cross-org kept {runs.runCount}; invariant {moneyCountInvariant(runs.kept, runs.moneyCents, runs.runCount) ? "holds" : "breaks"}.</p>
      <p className="text-[15px]">Ridden-by after close: {activeEdge(edges, HORSE, "ridden_by") ? "open" : "closed"}. Flag {flagOrAppeal("clear", "flag")}; match {nonRegisteredMatch(false, true)}.</p>
      <ReportBlock targetHref="/statbook" />
    </div>
  );
}
