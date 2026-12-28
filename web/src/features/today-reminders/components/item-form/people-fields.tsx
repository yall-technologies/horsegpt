"use client";
import { useState } from "react";
import { Field, Select } from "@/components/care/fields";
import type { BarnChoice } from "../../data/item-types";
import type { StartValues } from "./start-values";

/** Who sees it and who does it. A horse decides who sees its dates; without one, the barn does. */
export function PeopleFields({ v, id, barns, hasHorse, onPeople }: { v: StartValues; id: string; barns: BarnChoice[]; hasHorse: boolean; onPeople: (n: number) => void }) {
  const [who, setWho] = useState(v.isPrivate ? "private" : "shared");
  const [barnId, setBarnId] = useState(barns.some((b) => b.id === v.barnId) ? v.barnId : barns[0]?.id ?? "");
  const [people, setPeople] = useState(v.people);
  const barn = barns.find((b) => b.id === barnId);
  const pick = (next: string[]) => { setPeople(next); onPeople(next.length); };
  const flip = (p: string) => pick(people.includes(p) ? people.filter((x) => x !== p) : [...people, p]);
  const shared = who === "shared";
  return (
    <div className="grid gap-4">
      <Field label="Who sees it" htmlFor={`${id}-who`} hint={!shared ? "Nobody else sees this date." : hasHorse ? "Everyone who can see the horse's dates." : barn ? "Everyone on that barn's team." : "Only you, until you have a horse or a barn team."}>
        <Select id={`${id}-who`} name="who" value={who} onChange={(e) => { setWho(e.target.value); if (e.target.value === "private") pick([]); }} aria-describedby={`${id}-who-hint`}>
          <option value="shared">{hasHorse ? "People who can see the horse" : barn ? "My barn team" : "Shared"}</option>
          <option value="private">Just me</option>
        </Select>
      </Field>
      {shared && barns.length > 1 && (
        <Field label="Which barn" htmlFor={`${id}-barn`}>
          <Select id={`${id}-barn`} name="barn" value={barnId} onChange={(e) => { setBarnId(e.target.value); pick([]); }}>{barns.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
        </Field>
      )}
      {shared && barns.length === 1 && <input type="hidden" name="barn" value={barnId} />}
      {shared && barn && barn.people.length > 1 && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Who does it (optional)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {barn.people.map((p) => (
              <label key={p.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line bg-card px-3">
                <input type="checkbox" name="person" value={p.id} checked={people.includes(p.id)} onChange={() => flip(p.id)} className="h-6 w-6 shrink-0 accent-[var(--color-teal)]" />
                <span className="min-w-0 long-text">{p.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
