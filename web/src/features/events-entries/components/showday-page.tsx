import type { Metadata } from "next";
import { ButtonLink, EmptyState, EntityChip, ErrorState, Icon, PageHeader, ReportBlock } from "@core/ui";
import { EntryForm } from "./entry-form";
import { loadShowDay } from "../data/load-showday";

export const showDayMetadata: Metadata = { title: "ShowDay" };

export async function ShowDayPage() {
  const data = await loadShowDay();
  const next = data.shows[0];
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-5">
      <PageHeader title="ShowDay" action={<ButtonLink href="/showday/packet" size="sm" icon="doc">Show packet</ButtonLink>} />
      {data.failed ? (
        <ErrorState title="Couldn't load ShowDay" body="Some shows or entries didn't load. Refresh and try again." />
      ) : null}
      {data.shows.length === 0 ? (
        <EmptyState icon="flag" title="No shows yet" body="Shows you can enter land here when a producer posts one." action={{ label: "Find events", href: "/events" }} />
      ) : (
        <ul aria-label="Shows" className="grid divide-y divide-line overflow-hidden rounded-[16px] bg-card">
          {data.shows.map((show) => (
            <li key={show.id} className="grid gap-0.5 px-4 py-3">
              <p className="font-semibold">{show.title}</p>
              <p className="text-[14px] text-muted">{show.town ?? "Town not posted"} · {show.starts_on}</p>
              {show.claim_status === "claimed" ? null : <EntityChip role="Producer" label="not on HorseGPT yet" claimed={false} claimToken={data.invites.get(show.id)} />}
            </li>
          ))}
        </ul>
      )}
      {data.horse ? (
        <p className="flex items-center gap-2 text-[15px] text-muted">
          <Icon name={data.cogginsReady ? "check" : "alert"} size={18} />
          {data.cogginsReady ? `${data.horseName}'s Coggins is on file` : `No Coggins on file for ${data.horseName}`}
        </p>
      ) : null}
      {data.horse && next ? (
        <EntryForm
          horseUuid={data.horse.id}
          horseName={data.horseName}
          showId={next.id}
          orgUuid={next.event_uuid}
          cartCount={data.cart.count}
          papers={data.papers}
        />
      ) : data.horse ? null : (
        <EmptyState icon="horse" title="Add a horse to enter" action={{ label: "Open horses", href: "/horses" }} />
      )}
      <ReportBlock targetHref="/showday" />
    </div>
  );
}
