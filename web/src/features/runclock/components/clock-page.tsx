import type { Metadata } from "next";
import { EmptyState, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadClock } from "../data/load-clock";
import { ClockForm } from "./clock-form";

export const runClockMetadata: Metadata = { title: "RunClock" };

export async function RunClockPage() {
  const data = await loadClock();
  const entityUuid = data.horse?.id ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="RunClock" sub="Practice timer and first-barrel split." />
      {data.failed ? (
        <ErrorState title="Couldn't load RunClock" body="Live practice runs didn't load. Refresh and try again." />
      ) : null}
      <EntityShell entityType={data.horse ? "animal" : "person"} entityUuid={entityUuid} title={data.horseName} role={data.horse ? "Horse" : "Rider"} claimed={Boolean(data.horse)}>
        {data.practice ? (
          <>
            <p className="text-[28px] font-semibold">{data.practice}</p>
            <p className="text-[15px] text-muted">Split {data.split ?? "none"} · remainder {data.remainder ?? "none"}</p>
          </>
        ) : (
          <EmptyState title="No practice run yet" body="Save a practice time and first-barrel split." />
        )}
        <ClockForm horseUuid={data.horse?.id ?? ""} />
      </EntityShell>
      <ReportBlock targetHref="/clock" />
    </div>
  );
}
