import type { Metadata } from "next";
import { EntityChip, PageHeader, ReportBlock } from "@core/ui";
import { EntryForm } from "./entry-form";
import { DEMO_SHOWS, DEMO_EDGES, DEMO_HORSE } from "../data/demo-graph";
import { entryReady } from "../domain/coggins-ready";

export const showDayMetadata: Metadata = { title: "ShowDay" };

export function ShowDayPage() {
  const ready = entryReady({
    horseUuid: DEMO_HORSE,
    edges: DEMO_EDGES,
    waiverAttached: true,
    nowIso: "2026-06-13T12:00:00.000Z",
  });
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PageHeader title="ShowDay" sub="Find a show, enter every horse, and keep papers in the cart." />
      <ul className="grid gap-3">
        {DEMO_SHOWS.map((show) => (
          <li key={show.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
            <p className="font-semibold">{show.title}</p>
            <p className="text-[15px] text-muted">{show.town} · {show.startsOn}</p>
            <EntityChip role="Producer" label={show.title} claimed={show.claimed} claimToken={show.claimToken} />
          </li>
        ))}
      </ul>
      <p className="text-[15px]">Entry readiness: {ready.ready ? "Coggins and waiver attached" : ready.missing.join(", ")}</p>
      <EntryForm />
      <ReportBlock targetHref="/showday" />
    </div>
  );
}
