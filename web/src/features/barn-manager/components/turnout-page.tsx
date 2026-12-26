import { ButtonLink, EmptyState, ErrorState, Icon } from "@core/ui";
import { dayTitle } from "@/lib/care-dates";
import { barnView, type Asked } from "../data/barn";
import { horseCards } from "../data/horse-cards";
import { optionsFor } from "../data/options";
import { turnoutDay, type GroupToday, type TurnoutDay } from "../data/turnout";
import { barnSky } from "../data/weather";
import { clock, dots } from "../domain/say";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Part, Quiet, Row, Rows } from "./panel";
import { SkyLine } from "./sky-line";
import { TurnoutButtons, type TurnoutState } from "./turnout-row";
import { Warnings } from "./warnings";

const stateOf = (g: GroupToday): TurnoutState => (g.tick?.kept_in ? "kept" : g.tick?.in_at ? "in" : g.tick?.out_at ? "out" : "waiting");

type OutsideNotes = { gear: Map<string, string>; board: Map<string, string> };

function Groups({ day, barn, notes }: { day: TurnoutDay; barn: string; notes: OutsideNotes }) {
  if (day.state === "error") return <ErrorState title="Turnout didn't load." body="Reload the page to try again." />;
  if (!day.groups.length) return <EmptyState icon="sun" title="Nobody goes out today" body="A turnout group is the horses that go out together, with their days and times." action={{ label: "Set up turnout groups", href: "/barn/places" }} />;
  return (
    <Rows label="Turnout today">
      {day.groups.map((g) => {
        const says = (list: Map<string, string>) => g.animalIds.flatMap((id) => (list.has(id) ? [`${day.horses.find((h) => h.id === id)?.name}: ${list.get(id)}`] : []));
        return (
          <Row key={g.id} label={g.name} title={g.name} more={dots(g.place, g.outAt && `out ${clock(g.outAt)}`, g.inAt && `in ${clock(g.inAt)}`)}>
            <p className="long-text">{g.horses.join(", ") || "No horses in this group yet."}</p>
            {says(notes.board).map((w) => <p key={w} className="long-text text-[15px] font-semibold text-gold-ink">{w}</p>)}
            {says(notes.gear).map((w) => <p key={w} className="long-text text-[15px] text-muted">{w}</p>)}
            <TurnoutButtons barn={barn} group={g.id} name={g.name} state={stateOf(g)} kept={g.tick?.kept_in ?? null} />
          </Row>
        );
      })}
    </Rows>
  );
}

async function Board({ barn, today, edit }: { barn: string; today: string; edit: boolean }) {
  const [day, sky, cards, options] = await Promise.all([turnoutDay(barn, today), barnSky(barn, today), horseCards(barn), optionsFor(barn, ["horses"])]);
  const gear = new Map(cards.flatMap((c) => (c.turnout_gear ? [[c.animal_id, c.turnout_gear] as const] : [])));
  // a whiteboard note such as "Stall rest until Friday" must be seen before the group goes out
  const board = new Map(cards.flatMap((c) => (c.board_note ? [[c.animal_id, c.board_note] as const] : [])));
  const name = new Map(day.horses.map((h) => [h.id, h.name]));
  return (
    <div className="grid gap-6">
      <SkyLine sky={sky} />
      <Warnings title="Check before turnout" list={day.warnings.map((w) => w.text)} />
      <Part title={dayTitle(today)} action={<ButtonLink href="/barn/places" size="sm" icon="pencil">Change the groups</ButtonLink>}><Groups day={day} barn={barn} notes={{ gear, board }} /></Part>
      <Part title="Keep apart" about="Horses that should never be out together." action={edit && options.horses.length > 1 && <FormButton form="keepApart" barn={barn} options={options} label="Add a pair" icon="plus" />}>
        {day.pairs.length === 0 ? <Quiet>No pairs yet.</Quiet> : (
          <Rows label="Horses to keep apart">
            {day.pairs.map((p) => (
              <Row key={p.id} title={<span className="flex flex-wrap items-center gap-2">{name.get(p.animal_a) ?? "A horse"}<Icon name="close" size={16} />{name.get(p.animal_b) ?? "A horse"}</span>} more={p.reason}
                side={edit && <FormButton form="keepApart" barn={barn} options={options} values={p} label="Change" variant="ghost" about={`${name.get(p.animal_a)} and ${name.get(p.animal_b)}`} />} />
            ))}
          </Rows>
        )}
      </Part>
    </div>
  );
}

export async function TurnoutPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="turnout">{view.barn && <Board barn={view.barn.barn_id} today={view.today} edit={view.can.edit} />}</BarnFrame>;
}
