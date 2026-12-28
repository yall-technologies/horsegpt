import Link from "next/link";
import { ButtonLink, EmptyState } from "@core/ui";
import { barnView, type Asked } from "../data/barn";
import { careSheets } from "../data/horse-cards";
import { optionsFor } from "../data/options";
import { peopleNames } from "../data/people";
import { barnRows } from "../data/rows";
import { sheetHours } from "../data/share-hours";
import { DAY_NAMES } from "@/lib/barn-shared";
import { labelOf } from "../domain/lists";
import { clock, count, dots } from "../domain/say";
import type { Values } from "../domain/spec";
import { BarnFrame } from "./barn-frame";
import { FeedTicks } from "./feed-ticks";
import { FormButton } from "./form-button";
import { Part, Quiet, Row, Rows } from "./panel";
import { ShareSheet } from "./share-sheet";
import { TickBox } from "./tick-box";

type Job = { id: string; duty_key: string; user_id: string | null; days: number[]; at_time: string | null; minutes: number | null; note: string | null };
const daysOf = (days: number[]) => (days.length === DAY_NAMES.length ? "Every day" : days.map((d) => DAY_NAMES[d]).join(", "));

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div><dt className="text-[15px] text-muted">{label}</dt><dd className="long-text whitespace-pre-line">{children}</dd></div>;

async function Body({ barn, horse, view }: { barn: string; horse: string; view: Awaited<ReturnType<typeof barnView>> }) {
  const [sheets, options, names, all] = await Promise.all([
    careSheets(barn, view.today), optionsFor(barn, ["duties", "people"]), peopleNames(barn, view.me),
    barnRows<Job>("barn_horse_jobs", "id,duty_key,user_id,days,at_time,minutes,note", barn, { eq: { animal_id: horse, active: true }, order: "at_time" }),
  ]);
  const s = sheets.find((x) => x.id === horse);
  if (!s) return <EmptyState icon="horse" title="That horse isn't at this barn" action={{ label: "All care sheets", href: "/barn/horses" }} />;
  const who = (id: string | null) => (id ? names.get(id) ?? "A teammate" : "Whoever is on");
  const edit = view.can.edit;
  const hours = edit || (s.owner !== null && s.owner === view.me) ? await sheetHours(horse) : [];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Part title="Care sheet" action={edit && <FormButton form="horseCard" barn={barn} carry={{ animal_id: horse }} values={s.card as Values | undefined ?? undefined} name={`Care sheet for ${s.name}`} label="Change" icon="pencil" />}>
        <dl className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <Fact label="Where it lives">{s.place ?? "No stall set"}</Fact>
          <Fact label="Wears outside">{s.card?.turnout_gear ?? "Nothing written down"}</Fact>
          <Fact label="How to handle it">{s.card?.handling ?? "Nothing written down"}</Fact>
          {s.card?.board_note && <Fact label="On the whiteboard">{s.card.board_note}</Fact>}
        </dl>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/horses/${horse}`} size="sm" icon="horse">The horse&apos;s own page</ButtonLink>
          <ButtonLink href="/print/barn-feed?view=cards" size="sm" icon="doc">Print stall cards</ButtonLink>
        </div>
        {hours.length > 0 && <ShareSheet barn={barn} horse={horse} name={s.name} choices={hours} />}
      </Part>
      <Part title="Feed today" action={edit && <Link href="/barn/feed?view=plans">Change the plan</Link>}>{view.can.team ? <FeedTicks feeds={s.feeds} barn={barn} /> : <Quiet>The barn team ticks this off.</Quiet>}</Part>
      {view.can.team && s.jobs.length > 0 && <Part title="To do today">{s.jobs.map((j) => <TickBox key={j.id} what="job" barn={barn} id={j.id} on={j.done} label={labelOf(options.duties, j.duty_key)} more={dots(who(j.user_id), clock(j.at_time), j.note)} />)}</Part>}
      <Part title="Who does what" action={edit && <FormButton form="horseJob" barn={barn} options={options} carry={{ animal_id: horse }} label="Add a job" icon="plus" />}>
        {all.rows.length === 0 ? <Quiet>Nobody is put down for this horse yet.</Quiet> : (
          <Rows label="Jobs on this horse">
            {all.rows.map((j) => (
              <Row key={j.id} title={labelOf(options.duties, j.duty_key)} more={dots(who(j.user_id), daysOf(j.days), clock(j.at_time), j.minutes && count(j.minutes, "minute"), j.note)}
                side={edit && <FormButton form="horseJob" barn={barn} options={options} values={j} label="Change" variant="ghost" about={labelOf(options.duties, j.duty_key)} />} />
            ))}
          </Rows>
        )}
      </Part>
    </div>
  );
}

export async function HorsePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Asked }) {
  const [{ id }, view] = await Promise.all([params, barnView(searchParams)]);
  const sheets = view.barn ? await careSheets(view.barn.barn_id, view.today) : [];
  return <BarnFrame view={view} screen="horses" title={sheets.find((s) => s.id === id)?.name ?? "Care sheet"} sub={<Link href="/barn/horses">All care sheets</Link>}>{view.barn && <Body barn={view.barn.barn_id} horse={id} view={view} />}</BarnFrame>;
}
