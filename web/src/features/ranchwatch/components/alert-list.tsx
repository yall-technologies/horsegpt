import Link from "next/link";
import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { giveAlert } from "../actions/give-alert";
import { handleAlert } from "../actions/handle-alert";
import { removeRanchRow } from "../actions/remove";
import { FIELD } from "../config/limits";
import { whenWords } from "../domain/words";
import type { Person } from "../services/farm-people";
import type { Alert } from "../services/rows";

type Props = { alerts: Alert[]; people: Map<string, Person[]>; me: string; tz: string; linked?: boolean };
function One({ a, people, me, tz, linked }: { a: Alert; people: Person[]; me: string; tz: string; linked: boolean }) {
  const nameOf = (id: string) => (id === me ? "You" : people.find((p) => p.id === id)?.name ?? "Someone on the farm");
  const others = people.filter((p) => p.id !== me);
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
      <p className="text-[17px] font-semibold long-text">{a.title}</p>
      <p className="text-[15px] text-muted">{whenWords(a.created_at, tz)}</p>
      {a.assigned_to && <p className="text-[15px]"><span>Looking at it:</span> <span className="font-semibold">{nameOf(a.assigned_to)}</span></p>}
      {linked && a.device_id && <Link href={`/ranch/watch/${a.device_id}`} className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">See its readings</Link>}
      <MoreBox title="Mark it handled">
        <ActionForm action={handleAlert} submit="It's handled" hidden={{ id: a.id }}>
          <Box label="What was done" htmlFor={`did-${a.id}`} hint="You can leave this blank."><TextInput id={`did-${a.id}`} name="note" maxLength={FIELD.handled} /></Box>
        </ActionForm>
      </MoreBox>
      {a.farm_id && a.assigned_to !== me && <ActionForm action={giveAlert} submit="I'll look at it" variant="secondary" hidden={{ id: a.id, to: me }} />}
      {others.length > 0 && <MoreBox title="Ask someone to look">
        <ActionForm action={giveAlert} submit="Ask them" hidden={{ id: a.id }}>
          <Box label="Who" htmlFor={`who-${a.id}`}><Select id={`who-${a.id}`} name="to">{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Box>
        </ActionForm>
      </MoreBox>}
    </li>
  );
}
export const OpenAlerts = ({ alerts, people, me, tz, linked = true }: Props) => (
  <ul className="grid gap-3">{alerts.map((a) => <One key={a.id} a={a} people={(a.farm_id && people.get(a.farm_id)) || []} me={me} tz={tz} linked={linked} />)}</ul>
);
export function HandledAlerts({ alerts, me, tz }: { alerts: Alert[]; me: string; tz: string }) {
  return (
    <ul className="grid gap-3">
      {alerts.map((a) => (
        <li key={a.id} className="grid gap-1 border-b border-line pb-3 last:border-0">
          <p className="font-semibold long-text">{a.title}</p>
          <p className="text-[15px] text-muted">{whenWords(a.handled_at ?? a.created_at, tz)}</p>
          {a.handled_note && <p className="text-[15px] long-text">{a.handled_note}</p>}
          {a.owner_id === me && <SureForm action={removeRanchRow} hidden={{ id: a.id, what: "alert" }} label="Remove" sure="Tap again to remove" />}
        </li>
      ))}
    </ul>
  );
}
