import { Button } from "@core/ui";
import { DESK_TABS, DESK_WHO, deskHref, type DeskChoice } from "../domain/desk-view";
import { FilterLinks } from "./bits";

export function DeskFilters({ choice }: { choice: DeskChoice }) {
  return (
    <div className="mb-4 grid gap-3">
      <FilterLinks label="Ticket status" current={choice.tab} items={DESK_TABS.map(([k, label]) => ({ key: k, label, href: deskHref(choice, { tab: k }) }))} />
      <FilterLinks label="Who has it" current={choice.who} items={DESK_WHO.map(([k, label]) => ({ key: k, label, href: deskHref(choice, { who: k }) }))} />
      <form action="/admin/support" role="search" className="flex flex-wrap items-end gap-2">
        {choice.tab !== "open" && <input type="hidden" name="status" value={choice.tab} />}
        {choice.who !== "all" && <input type="hidden" name="who" value={choice.who} />}
        <input type="hidden" name="days" value={choice.days} />
        <div className="field min-w-0 flex-1">
          <label htmlFor="desk-q">Search subject, member, label or words in a message</label>
          <input id="desk-q" name="q" type="search" className="input" defaultValue={choice.q} maxLength={80} />
        </div>
        <Button type="submit">Search</Button>
      </form>
    </div>
  );
}
