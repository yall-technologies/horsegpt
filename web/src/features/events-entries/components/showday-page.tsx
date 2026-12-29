import type { Metadata } from "next";
import { EmptyState, EntityChip, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { EntryForm } from "./entry-form";
import { loadShowDay } from "../data/load-showday";

export const showDayMetadata: Metadata = { title: "ShowDay" };

export async function ShowDayPage() {
  const data = await loadShowDay();
  const entityUuid = data.horse?.id ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PageHeader title="ShowDay" sub="Find a show, enter every horse, and keep papers in the cart." />
      {data.failed ? (
        <ErrorState title="Couldn't load ShowDay" body="Live show or entry rows didn't load. Refresh and try again." />
      ) : null}
      <EntityShell
        entityType={data.horse ? "animal" : "person"}
        entityUuid={entityUuid}
        title={data.horseName}
        role={data.horse ? "Horse" : "Rider"}
        claimed={Boolean(data.horse)}
      >
        {data.shows.length === 0 ? (
          <EmptyState title="No shows yet" body="When a producer posts a show, it lands here for entry." />
        ) : (
          <ul className="grid gap-3">
            {data.shows.map((show) => (
              <li key={show.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                <p className="font-semibold">{show.title}</p>
                <p className="text-[15px] text-muted">{show.town ?? "Town pending"} · {show.starts_on}</p>
                <EntityChip role="Producer" label={show.title} claimed={show.claim_status === "claimed"} claimToken={data.invites.get(show.id)} />
              </li>
            ))}
          </ul>
        )}
        <p className="text-[15px]">Coggins: {data.cogginsReady ? "ready, negative and in date" : data.horse ? `not ready. ${data.cogginsWhy}` : "add a horse first"} · cart {data.replay} · invites {data.inviteCount}</p>
        {data.horse && !data.cogginsReady ? <p className="text-[15px]"><a href={`/health/coggins?horse=${data.horse.id}`}>Add {data.horseName}&rsquo;s Coggins</a></p> : null}
        <p className="text-[15px]"><a href="/showday/packet">Open the Show-Day Packet</a></p>
        {data.horse && data.shows[0] ? (
          <EntryForm
            horseUuid={data.horse.id}
            horseName={data.horseName}
            showId={data.shows[0].id}
            orgUuid={data.shows[0].event_uuid}
            cartCount={data.cart.count}
            papers={data.papers}
          />
        ) : (
          <EmptyState title="Add a horse to enter" body="ShowDay needs a horse in your barn before the cart can save." action={{ label: "Open horses", href: "/horses" }} />
        )}
      </EntityShell>
      <ReportBlock targetHref="/showday" />
    </div>
  );
}
