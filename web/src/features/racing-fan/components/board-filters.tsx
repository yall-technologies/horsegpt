import { Field, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { TRACK_MAX } from "../config/limits";
import { VIEWS, boardHref, type BoardQuery } from "../domain/board-query";
import { DISCIPLINES } from "../domain/race";
import { SCOPES, SPANS } from "../domain/spans";
import { PillLinks } from "./pill-links";

/** When, who and what the leaders list counts. */
export function BoardFilters({ q }: { q: BoardQuery }) {
  const kept = [["span", q.span], ["who", q.who], ["view", q.view], ["show", q.show ? "1" : ""]] as const;
  return (
    <div className="grid gap-3">
      <PillLinks label="Rank by" items={VIEWS.map(([view, label]) => ({ label, href: boardHref(q, { view }), on: q.view === view }))} />
      {q.view !== "share" && <PillLinks label="When" items={SPANS.map(([span, label]) => ({ label, href: boardHref(q, { span }), on: q.span === span }))} />}
      <PillLinks label="Who" items={SCOPES.map(([who, label]) => ({ label, href: boardHref(q, { who }), on: q.who === who }))} />
      <form method="get" action="/race-picks/leaders" className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        {kept.map(([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />)}
        <Field label="Sport" htmlFor="board-sport">
          <Select key={q.sport} id="board-sport" name="sport" defaultValue={q.sport}>
            <option value="">Any sport</option>
            {DISCIPLINES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Track" htmlFor="board-track">
          <TextInput key={q.track} id="board-track" name="track" defaultValue={q.track} maxLength={TRACK_MAX} />
        </Field>
        <Button type="submit">Show</Button>
      </form>
    </div>
  );
}
