import { EmptyState } from "@core/ui";
import { labelOf } from "../domain/lists";
import { clock, dots } from "../domain/say";
import { barnView, type Asked } from "../data/barn";
import { careSheets } from "../data/horse-cards";
import { optionsFor } from "../data/options";
import { peopleNames } from "../data/people";
import { BarnFrame } from "./barn-frame";
import { FeedTicks } from "./feed-ticks";
import { TickBox } from "./tick-box";
import { TroubleButton } from "./trouble-button";
import { WalkDeck } from "./walk-deck";

async function Walk({ barn, today, me }: { barn: string; today: string; me: string | null }) {
  const [sheets, options, names] = await Promise.all([careSheets(barn, today), optionsFor(barn, ["duties"]), peopleNames(barn, me)]);
  if (!sheets.length) return <EmptyState icon="horse" title="No horses at this barn yet" action={{ label: "Put a horse in a stall", href: "/barn/places" }} />;
  return (
    <WalkDeck stops={sheets.map((s) => ({ id: s.id, name: s.name, place: s.place ?? "No stall set", left: s.feeds.filter((f) => !f.ticked).length + s.jobs.filter((j) => !j.done).length }))}>
      {sheets.map((s) => (
        <div key={s.id} className="grid gap-4">
          {s.card?.board_note && <p className="rounded-[12px] border border-gold-line bg-gold-soft p-3 font-semibold">{s.card.board_note}</p>}
          {s.card?.handling && <p className="long-text whitespace-pre-line">{s.card.handling}</p>}
          <FeedTicks feeds={s.feeds} barn={barn} />
          {s.jobs.map((j) => <TickBox key={j.id} what="job" barn={barn} id={j.id} on={j.done} label={labelOf(options.duties, j.duty_key)} more={dots(j.user_id ? names.get(j.user_id) ?? "A teammate" : "Whoever is on", clock(j.at_time), j.note)} />)}
          <TroubleButton barn={barn} horse={s.id} name={s.name} />
        </div>
      ))}
    </WalkDeck>
  );
}

export async function WalkPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="walk">{view.barn && <Walk barn={view.barn.barn_id} today={view.today} me={view.me} />}</BarnFrame>;
}
