import type { Metadata } from "next";
import { EmptyState, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadPostTime } from "../data/load-posttime";
import { PickForm } from "./pick-form";

export const postTimeMetadata: Metadata = { title: "PostTime" };

export async function PostTimePage() {
  const data = await loadPostTime();
  const entityUuid = data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="PostTime" sub="Free race picks for fun and points. BET-1: no betting." />
      {data.failed ? (
        <ErrorState title="Couldn't load PostTime" body="Live race pick rows didn't load. Refresh and try again." />
      ) : null}
      <EntityShell entityType="person" entityUuid={entityUuid} title="Fan picks" role="Rider" claimed={Boolean(data.me)}>
        {data.pick ? (
          <>
            <p className="text-[15px]">{data.pick.race_label}: {data.pick.pick_label}</p>
            <p className="text-[15px]">Betting closed: {data.bettingClosed ? "yes" : "no"} · points {data.scored}</p>
          </>
        ) : (
          <EmptyState title="No picks yet" body="Save a race pick for fun and points. Betting stays closed." />
        )}
        <PickForm />
      </EntityShell>
      <ReportBlock targetHref="/racing/posttime" />
    </div>
  );
}
