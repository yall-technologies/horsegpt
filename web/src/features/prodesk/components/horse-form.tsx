import Link from "next/link";
import { DeskForm } from "@core/desk/desk-form";
import { LongField, PickField, TextField, TickField } from "@core/desk/fields";
import { saveHorse } from "../actions/save-horse";
import { horsesICanSee, proPeople } from "../data/horses";
import { ABOUT_MAX, NAME_MAX, PLACE_MAX } from "../domain/lengths";
import type { Horse } from "../domain/types";

/** Every box goes to the database on each save, so each one starts with what is there now. */
export async function HorseForm({ page, horse: h }: { page: string; horse?: Horse }) {
  const [people, seen] = await Promise.all([proPeople(page), horsesICanSee()]);
  const who = people.map((p) => ({ code: p.id, name: p.name }));
  if (h?.person_id && !people.some((p) => p.id === h.person_id)) who.push({ code: h.person_id, name: h.person ?? "The person already on this horse" });
  const linked = seen.rows.map((a) => ({ code: a.id, name: a.name || a.barn_name || "Horse with no name yet" }));
  if (h?.animal_id && !seen.rows.some((a) => a.id === h.animal_id)) linked.push({ code: h.animal_id, name: "The owner's horse already linked" });
  return (
    <DeskForm action={saveHorse} submit={h ? "Save changes" : "Add this horse"} hidden={{ page, horse: h?.id }} keep={Boolean(h)}>
      <TextField name="name" label="Horse's name" max={NAME_MAX} required value={h?.name} placeholder="Biscuit" />
      <PickField name="person_id" label="Who you deal with" hint="From your contact list." none="No one yet" choices={who} value={h?.person_id} />
      <p className="text-[14.5px]"><Link href={`/crm?page=${page}`} className="inline-flex min-h-12 items-center">Add a person to your contact list</Link></p>
      {linked.length > 0 && <PickField name="animal_id" label="Link to the owner's horse" hint="Only horses you can already see. Linking lets you send visit records to the owner." none="Not linked" choices={linked} value={h?.animal_id} />}
      <TextField name="place" label="Where it lives" max={PLACE_MAX} value={h?.place} />
      <LongField name="about" label="Good to know" hint="Manners, feet, history." max={ABOUT_MAX} value={h?.about} />
      <TextField name="cycle_days" label="Days between visits" hint="Leave empty if there is no set cycle." numbers value={h?.cycle_days} />
      <TextField name="last_on" label="Last seen" type="date" value={h?.last_on} />
      <TextField name="next_on" label="Next due" type="date" value={h?.next_on} />
      {h && <TickField name="archived" label="Put this horse away" hint="It leaves your list and due days. Its visits are kept." on={h.archived} />}
    </DeskForm>
  );
}
