import type { Metadata } from "next";
import { EntityChip, EntityShell, PageHeader, ReportBlock } from "@core/ui";
import { parseFlyerText } from "../domain/flyer-import";
import { spacedDraw, drawHonorsGap } from "../domain/spaced-draw";
import { markConflicts } from "../domain/timing-winner";
import { necStatus, splitPayouts } from "../domain/payouts";
import { OFFICE_LIMITS } from "../config/office-limits";

export const showOfficeMetadata: Metadata = { title: "ShowOffice" };

const FLYER = "Red River Saturday\ntown: Durant\ndate: 2026-06-13\nclass: Open 4D";
const RIDER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RIDER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const FIRST_PCT = 60;
const POT_CENTS = 100000;
const RUN_FAST = 15000;
const RUN_SLOW = 16200;
const PAID_CENTS = 250000;

export function ShowOfficePage() {
  const flyer = parseFlyerText(FLYER);
  const draw = spacedDraw([
    { riderId: RIDER_A, horseCount: 2 },
    { riderId: RIDER_B, horseCount: 1 },
  ]);
  const timing = markConflicts([
    { id: "laser-1", sourceKind: "laser", officialScorer: false, timeMs: RUN_FAST },
    { id: "official-1", sourceKind: "manual", officialScorer: true, timeMs: RUN_FAST },
  ]);
  const pays = splitPayouts(
    [{ riderId: RIDER_A, timeMs: RUN_FAST }, { riderId: RIDER_B, timeMs: RUN_SLOW }],
    POT_CENTS,
    FIRST_PCT,
    OFFICE_LIMITS.divisionFour,
    OFFICE_LIMITS.dSplitSeconds,
    OFFICE_LIMITS.msPerSecond,
  );
  const nec = necStatus(PAID_CENTS, OFFICE_LIMITS.necThresholdCents);
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PageHeader title="ShowOffice" sub="Free producer mode: flyer, gate, draw, timer, payouts." />
      <EntityShell entityType="event_show" entityUuid={RIDER_A} title={flyer.title} role="Producer" claimed={false} claimToken="lane2officeclaim">
        <p className="text-[15px]">{flyer.town} · {flyer.startsOn} · {flyer.classes.join(", ")}</p>
      </EntityShell>
      <EntityChip role="Producer" label="Unclaimed office" claimed={false} claimToken="lane2officeclaim" />
      <p className="text-[15px]">5-run spaced draw holds gap: {drawHonorsGap(draw, OFFICE_LIMITS.drawGapRuns) ? "yes" : "no"} · slots {draw.length}</p>
      <p className="text-[15px]">Official scorer winner: {timing.winnerId}</p>
      <p className="text-[15px]">4D payouts posted: {pays.length}. 1099-NEC: {nec}.</p>
      <ReportBlock targetHref="/showoffice" />
    </div>
  );
}
