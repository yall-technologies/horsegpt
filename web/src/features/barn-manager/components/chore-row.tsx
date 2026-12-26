import { Badge, Photo } from "@core/ui";
import type { Chore } from "../data/chores";
import { dots } from "../domain/say";
import type { Options } from "../domain/spec";
import { FormButton } from "./form-button";
import { Row } from "./panel";
import { TapButton } from "./tap-button";

type Props = { chore: Chore; barn: string; when: string; names: Map<string, string>; places: Map<string, string>; photos: Record<string, string>; edit: boolean; canDo: boolean; options: Options };
const TONE = { todo: "neutral", doing: "teal", done: "ok" } as const;
const WORDS = { todo: "To do", doing: "Being done", done: "Done" } as const;

/** One chore: who it's for, how far along it is, and the buttons that move it along. */
export function ChoreRow({ chore: c, barn, when, names, places, photos, edit, canDo, options }: Props) {
  const did = c.reports.reduce((n, r) => n + (r.count_done ?? 0), 0);
  const who = c.assignees.map((id) => names.get(id) ?? "A teammate").join(", ");
  const args = { event: c.eventId, occurs_at: c.originalAt };
  const asks = Boolean(c.more?.count_total || c.more?.needs_photo);
  const shots = c.reports.flatMap((r) => (r.photo_path && photos[r.photo_path] ? [photos[r.photo_path]] : []));
  return (
    <Row label={c.title} title={c.title} more={dots(when, who || "Anybody", c.more?.place_id && places.get(c.more.place_id), c.animalName, c.more?.count_total && `${did} of ${c.more.count_total}`)} side={<Badge tone={TONE[c.state]}>{WORDS[c.state]}</Badge>}>
      {c.reports.filter((r) => r.note).map((r) => <p key={r.user_id} className="long-text text-[15px]">{names.get(r.user_id) ?? "A teammate"}: {r.note}</p>)}
      {shots.length > 0 && <div className="flex gap-2 overflow-x-auto">{shots.map((s) => <Photo key={s} src={s} alt={`Photo of ${c.title}`} className="h-24 w-24 rounded-[12px] border border-line object-cover" />)}</div>}
      <div className="flex flex-wrap gap-2">
        {canDo && c.state === "todo" && <TapButton act="choreStart" args={args} label="Start" aria={`Start ${c.title}`} />}
        {canDo && c.state !== "done" && (asks
          ? <FormButton form="choreReport" barn={barn} carry={{ ...args, state: "done" }} label="Done" variant="primary" icon="check" aria={`Done: ${c.title}`} />
          : <TapButton act="choreDone" args={args} label="Done" variant="primary" icon="check" aria={`Done: ${c.title}`} />)}
        {canDo && c.state !== "todo" && <TapButton act="choreReopen" args={args} label="Not done after all" variant="ghost" aria={`Not done after all: ${c.title}`} />}
        {edit && <FormButton form="choreMore" barn={barn} options={options} carry={{ event_id: c.eventId }} values={c.more ?? undefined} label="Details" variant="ghost" aria={`Details of ${c.title}`} />}
      </div>
    </Row>
  );
}
