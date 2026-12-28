import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, Section } from "@/components/breeding/bits";
import { money } from "@/lib/data/breeding";
import { ErrorState } from "@core/ui/error-state";
import { removeSeason } from "../actions/remove-season";
import { loadSeasons } from "../services/load-seasons";
import { DeskSeasonForm } from "./desk-season-form";

export async function DeskSeasons({ stallion, year }: { stallion: string; year: number }) {
  const s = await loadSeasons(stallion);
  return (
    <Section id="seasons-h" title="Seasons" sub="Each year's fees, places and guarantee.">
      {s.state === "error" && <ErrorState title="Seasons can't be read right now" body="Try again in a minute." />}
      {s.state !== "error" && !s.rows.length && <p className="text-muted">No seasons yet. Add this year&apos;s below so members see the fee and places.</p>}
      {s.rows.map((season) => (
        <Disclosure key={season.id} summary={`${season.season_year}: ${season.fee_cents == null ? "fee not set" : money(season.fee_cents)} · ${season.places == null ? "no limit" : `${season.places} places`} · ${season.is_open ? "open" : "closed"}`}>
          <div className="grid gap-4">
            <DeskSeasonForm stallion={stallion} season={season} year={year} />
            <ActionForm action={removeSeason} submit="Remove this season" icon="trash" variant="secondary" hidden={{ stallion, season: season.id }} />
          </div>
        </Disclosure>
      ))}
      <Disclosure summary="Add a season"><DeskSeasonForm stallion={stallion} year={year} /></Disclosure>
    </Section>
  );
}
