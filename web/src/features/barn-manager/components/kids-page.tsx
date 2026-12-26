import { ButtonLink, EmptyState } from "@core/ui";
import { timeIn } from "@/lib/care-dates";
import { barnView, type Asked, type BarnView } from "../data/barn";
import { ask } from "../data/call";
import { barnChores, onToday } from "../data/chores";
import { fileLinks } from "../data/files";
import { optionsFor } from "../data/options";
import { peopleNames } from "../data/people";
import { count, dots } from "../domain/say";
import { streak } from "../domain/streak";
import { BarnFrame } from "./barn-frame";
import { ChoreRow } from "./chore-row";
import { Part, Quiet, Row, Rows } from "./panel";

type Score = { user_id: string; first_name: string | null; points: number; done: number; last_on: string | null; days: string[] };

async function Body({ view, barn }: { view: BarnView; barn: string }) {
  const { tz, today, can } = view;
  const [chores, scores, names, options] = await Promise.all([barnChores(barn, tz), ask<Score>("barn_kid_scores", { p_barn: barn }), peopleNames(barn, view.me), optionsFor(barn, ["places", "clients"])]);
  const list = chores.rows.filter((c) => c.more?.for_kids && onToday(c, today));
  const photos = await fileLinks(list.flatMap((c) => c.reports.map((r) => r.photo_path)));
  const places = new Map(options.places.map((p) => [p.value, p.label]));
  return (
    <div className="grid gap-6">
      <Part title="Today" action={can.edit && <ButtonLink href="/barn/team?tab=chores" size="sm" icon="plus">Add a chore</ButtonLink>}>
        {list.length ? <Rows label="Kids' chores today">{list.map((c) => <ChoreRow key={`${c.eventId}${c.originalAt}`} chore={c} barn={barn} when={dots(!c.allDay && timeIn(c.occursAt, tz), c.more?.points && count(c.more.points, "point"))} names={names} places={places} photos={photos} edit={can.edit} money={can.money} canDo={can.team || Boolean(view.me && c.assignees.includes(view.me))} options={options} />)}</Rows>
          : <EmptyState icon="star" title="No kids' chores today" body={can.edit ? "Add a chore, open its details and tick that it is for kids." : "When the barn gives you a chore, it shows up here."} />}
      </Part>
      <Part title="Points" about="Points are for fun. They are never money.">
        {scores.rows.length ? (
          <Rows label="Points">
            {scores.rows.map((s) => <Row key={s.user_id} title={s.user_id === view.me ? "You" : s.first_name ?? "A helper"} more={dots(count(Number(s.done), "chore"), streak(s.days, today) > 1 && `${streak(s.days, today)} days in a row`)} side={<span className="num text-[22px] font-bold">{count(Number(s.points), "point")}</span>} />)}
          </Rows>
        ) : <Quiet>No points yet. The first finished chore starts the list.</Quiet>}
      </Part>
    </div>
  );
}

export async function KidsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="kids">{view.barn && <Body view={view} barn={view.barn.barn_id} />}</BarnFrame>;
}
