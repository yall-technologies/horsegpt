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
      <PageHeader title="PostTime" sub="Free race picks for fun and points. No betting." />
      {data.failed ? (
        <ErrorState title="Couldn't load PostTime" body="Check your signal and try again." />
      ) : null}
      <EntityShell entityType="person" entityUuid={entityUuid} title="Fan picks" role="Rider" claimed={Boolean(data.me)}>
        {data.pick ? (
          <>
            <p className="text-[15px]">{data.pick.race_label}: {data.pick.pick_label}</p>
            <p className="text-[15px]">{data.scored} points{data.bettingClosed ? "" : ". Picks are still open"}</p>
          </>
        ) : (
          <EmptyState title="No picks yet" body="Pick a horse and earn points if it wins." />
        )}
        <PickForm />
      </EntityShell>
      <ReportBlock targetHref="/racing/posttime" />
    </div>
  );
}
