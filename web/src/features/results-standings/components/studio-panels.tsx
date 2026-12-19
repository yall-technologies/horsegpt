import type { BoardRow, CheckRow, PickRow } from "../data/studio-read";
import type { ListItem } from "../data/rules";
import { CHECK_NUMBERS, floorsText } from "../domain/check-settings";
import { FIELD } from "../config/limits";
import { Act } from "./act";
import { Block, Line } from "./frame";
import { day } from "./format";

const BACK = "/results/studio";
const Reason = () => <label className="field">Reason (logged)<input name="reason" required minLength={FIELD.minNote} className="input" /></label>;
const Text = ({ name, label, value, max = FIELD.name }: { name: string; label: string; value?: string | number | null; max?: number }) => (
  <label className="field">{label}<input name={name} defaultValue={value ?? ""} maxLength={max} className="input" /></label>
);

// Standings boards (RS-C13): title, group, season rule, qualifying line and the official page, each change logged.
export function BoardsPanel({ boards, groups }: { boards: BoardRow[]; groups: ListItem[] }) {
  const form = (b?: BoardRow) => (
    <>
      {!b && <Text name="id" label="Board key (a-z, 0-9, _)" max={FIELD.board} />}
      <Text name="title" label="Title" value={b?.title} /><Text name="association" label="Association" value={b?.association} />
      <Text name="kind" label="Kind (world, of_the_year...)" value={b?.kind} />
      <label className="field">Group<select name="group" defaultValue={b?.board_group} className="input">{groups.map((g) => <option key={g.item_key} value={g.item_key}>{g.label}</option>)}</select></label>
      <Text name="season_rule" label="Season rule" value={b?.season_rule} max={FIELD.note} />
      <Text name="qualify_count" label="Qualifying places" value={b?.qualify_count} /><Text name="cut_label" label="Line name" value={b?.cut_label} />
      <Text name="official_url" label="Official page (https)" value={b?.official_url} max={FIELD.link} /><Text name="sort" label="Order" value={b?.sort ?? 0} />
      <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={b?.enabled ?? true} />Shown</label><Reason />
    </>
  );
  return (
    <Block title="Standings boards" n={boards.length}>
      <ul className="divide-y divide-line">{boards.map((b) => (
        <Line key={b.id}><span className="flex-1">{b.title}{b.enabled ? "" : " (hidden)"}{b.qualify_count ? ` · top ${b.qualify_count} ${b.cut_label ?? ""}` : ""}</span>
          <Act act="board_save" back={BACK} values={{ id: b.id }} submit="Save">{form(b)}</Act></Line>
      ))}</ul>
      <Act act="board_save" back={BACK} submit="Add a board">{form()}</Act>
    </Block>
  );
}

// Automatic checks on member-added runs (W44): on or off, and the numbers each rule uses.
export function ChecksPanel({ checks }: { checks: CheckRow[] }) {
  return (
    <Block title="Automatic checks" n={checks.length}>
      <ul className="divide-y divide-line">{checks.map((c) => (
        <Line key={c.item_key}><span className="flex-1">{c.label}{c.enabled ? "" : " (off)"}</span>
          <Act act="check_set" back={BACK} values={{ item: c.item_key, label: c.label, sort: String(c.sort) }} submit="Save">
            {"floors" in c.extra && (
              <label className="field">Fastest believable time, one per line (word = seconds)
                <textarea name="floors" defaultValue={floorsText(c.extra.floors)} rows={3} className="input" /></label>
            )}
            {(CHECK_NUMBERS[c.item_key] ?? []).map((n) => <Text key={n.key} name={n.key} label={n.label} value={c.extra[n.key] as number | undefined} />)}
            <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={c.enabled} />On</label><Reason />
          </Act></Line>
      ))}</ul>
    </Block>
  );
}

// Fan games (R29): open a pick, score it once results are official, add a day's trivia. Points only, never money.
export function GamesPanel({ picks }: { picks: PickRow[] }) {
  return (
    <Block title="Fan games" n={picks.length}>
      <ul className="divide-y divide-line">{picks.map((p) => (
        <Line key={p.id}><span className="flex-1">{p.title} · locks {day(p.locks_at)}</span>
          <Act act="pick_score" back={BACK} values={{ pick: p.id }} submit="Score">
            <Text name="winner" label="Winner" /><label className="field">Top five, one per line<textarea name="top5" rows={5} className="input" /></label>
          </Act></Line>
      ))}</ul>
      <Act act="pick_open" back={BACK} submit="Open a pick">
        <Text name="title" label="Title" /><Text name="event_ref" label="Event" /><Text name="class" label="Class" />
        <label className="field">Choices, one per line<textarea name="choices" rows={4} required className="input" /></label>
        <label className="field">Locks at<input name="locks" type="datetime-local" required className="input" /></label>
      </Act>
      <Act act="trivia_add" back={BACK} submit="Add trivia">
        <label className="field">Day<input name="asked_on" type="date" className="input" /></label><Text name="question" label="Question" max={FIELD.place} />
        <label className="field">Choices, one per line<textarea name="choices" rows={4} required className="input" /></label>
        <Text name="answer" label="Right answer (choice number)" /><Text name="source" label="Published result it comes from" max={FIELD.place} /><Reason />
      </Act>
    </Block>
  );
}
