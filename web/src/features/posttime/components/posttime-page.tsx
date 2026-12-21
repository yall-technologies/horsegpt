import type { Metadata } from "next";
import { PageHeader, ReportBlock } from "@core/ui";
import { assertNoBetting } from "../domain/fan-picks";

export const postTimeMetadata: Metadata = { title: "PostTime" };

const WIN_POINTS = 10;

export function PostTimePage() {
  const pick = { raceLabel: "Race 4", pickLabel: "Dash Ta Fame", points: WIN_POINTS, betKind: "none" as const };
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="PostTime" sub="Free race picks for fun and points. BET-1: no betting." />
      <p className="text-[15px]">{pick.raceLabel}: {pick.pickLabel}</p>
      <p className="text-[15px]">Betting closed: {assertNoBetting(pick) ? "yes" : "no"}</p>
      <ReportBlock targetHref="/racing/posttime" />
    </div>
  );
}
