import type { Metadata } from "next";
import { EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadClock } from "../data/load-clock";
import { ClockForm } from "./clock-form";

export const runClockMetadata: Metadata = { title: "RunClock" };

export async function RunClockPage() {
  const data = await loadClock();
  const entityUuid = data.horse?.id ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="RunClock" sub="Your practice runs" />
      {data.failed ? (
        <ErrorState title="Couldn't load RunClock" body="Check your signal and try again." />
      ) : null}
      <EntityShell entityType={data.horse ? "animal" : "person"} entityUuid={entityUuid} title={data.horseName} role={data.horse ? "Horse" : "Rider"} claimed={Boolean(data.horse)}>
        {data.practice ? (
          <>
            <p className="text-[14px] text-muted">Best run</p>
            <p className="num text-[44px] font-bold tracking-[-.03em]">{data.practice}</p>
            <p className="text-[15px] text-muted">{data.split ? `First barrel ${data.split}, then ${data.remainder}` : "No first barrel time"}</p>
          </>
        ) : (
          <p className="text-[15px] text-muted">Your best run shows here once you save one.</p>
        )}
        <ClockForm horseUuid={data.horse?.id ?? ""} />
      </EntityShell>
      <ReportBlock targetHref="/clock" />
    </div>
  );
}
