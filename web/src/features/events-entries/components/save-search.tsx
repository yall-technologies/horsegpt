import { Icon } from "@core/ui/icons";
import { Field, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { saveSearchAction } from "../actions/save-search";
import { filterWords, finderHref, type Filters } from "../domain/filters";
import { kindLabel } from "./event-card";

export function SaveSearch({ f, alertsOn }: { f: Filters; alertsOn: boolean }) {
  return (
    <details className="rounded-[14px] border border-line bg-side px-4 py-1">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold"><Icon name="bell" className="text-teal" />Save this search</summary>
      <EventForm action={saveSearchAction} hidden={{ search: finderHref(f).split("?")[1] ?? "" }} submit="Save search" className="pb-3">
        <p className="text-[15px] text-muted">{filterWords(f, kindLabel)}. {alertsOn ? "You get a notice when a new event fits." : "Notices for new events aren't on yet. Your search is kept and starts when they are."}</p>
        <Field label="Name" htmlFor="ss-name"><TextInput id="ss-name" name="name" maxLength={120} placeholder="For example: Barrel races near me" autoComplete="off" /></Field>
        <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="weekly" value="1" className="h-5 w-5 accent-teal" />One list a week instead of a notice each time</label>
      </EventForm>
    </details>
  );
}
