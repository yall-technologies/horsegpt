import { centsLabel } from "@/lib/incentives";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { placesWords } from "../domain/directory-query";
import type { PostedSeason, StallionExtras } from "../services/load-stallion-page";

export function PublicStallionSeasons({ extras }: { extras: StallionExtras }) {
  return (
    <section aria-labelledby="season-h" className="grid gap-3">
      <h2 id="season-h">Breeding seasons</h2>
      {extras.seasonsState === "error" ? <ErrorState title="Season details can't be read right now" body="Try again in a minute." />
        : !extras.seasons.length ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">Nothing posted for {extras.years.join(" or ")} yet. Send a request or a message to ask.</p>
        : <ul className="grid gap-2 sm:grid-cols-2">{extras.seasons.map((s) => <SeasonCard key={s.id} s={s} />)}</ul>}
    </section>
  );
}

function SeasonCard({ s }: { s: PostedSeason }) {
  const fees = [["Stud fee", s.fee_cents], ["Booking fee", s.booking_fee_cents], ["Chute fee", s.chute_fee_cents]] as const;
  return (
    <li className="grid min-w-0 content-start gap-2 rounded-[14px] border border-line bg-card p-4">
      <h3 className="flex flex-wrap items-center gap-2 text-[17px] num">{s.season_year} season
        <Badge tone={s.is_open && s.places_left !== 0 ? "ok" : "warn"}>{!s.is_open ? "Closed" : s.places_left === 0 ? "Season full" : "Open"}</Badge></h3>
      <dl className="grid gap-1">
        {fees.filter(([label, v]) => v != null || label === "Stud fee").map(([label, v]) => (
          <div key={label} className="flex flex-wrap justify-between gap-2"><dt className="text-muted">{label}</dt><dd className="font-semibold num">{v != null ? centsLabel(v) : "On request"}</dd></div>
        ))}
      </dl>
      {placesWords(s.places_left) && <p className="num">{placesWords(s.places_left)}</p>}
      <p>{s.live_foal ? "Live foal guarantee" : "No live foal guarantee listed"}</p>
      {s.note && <p className="whitespace-pre-line text-[15px] long-text">{s.note}</p>}
    </li>
  );
}
