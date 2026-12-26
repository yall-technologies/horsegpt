"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { addMember } from "../actions/add-member";
import { setTitle } from "../actions/set-title";
import type { Option } from "../domain/spec";
import { Finder } from "./finder";
import { RunButton } from "./tap-button";

const TitleSelect = ({ id, value, titles, pick, label }: { id: string; value: string; titles: readonly Option[]; pick: (key: string) => void; label: string }) => (
  <Field label={label} htmlFor={id} className="min-w-0 flex-1 basis-40"><Select id={id} value={value} onChange={(e) => pick(e.target.value)}>{titles.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select></Field>
);

/** Somebody's job title. Picking another one takes one more tap, then what they can see follows it. */
export function TitlePicker({ barn, user, name, now, titles }: { barn: string; user: string; name: string; now: string; titles: readonly Option[] }) {
  const id = useId();
  const [key, setKey] = useState(now);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <TitleSelect id={id} value={key} titles={now ? titles : [{ value: "", label: "No title yet" }, ...titles]} pick={setKey} label={`Job title of ${name}`} />
      {key && key !== now && <RunButton label={`Make ${name} ${titles.find((t) => t.value === key)?.label ?? ""}`} go={() => setTitle(barn, user, key)} />}
    </div>
  );
}

/** Finds people already on HorseGPT and adds them, no link needed. */
export function AddMember({ barn, titles, here }: { barn: string; titles: readonly Option[]; here: readonly string[] }) {
  const id = useId();
  const [key, setKey] = useState(titles.find((t) => t.value === "barn_hand")?.value ?? titles[0]?.value ?? "");
  return (
    <div className="grid gap-4">
      <TitleSelect id={id} value={key} titles={titles} pick={setKey} label="Job title" />
      <Finder what="members" label="Their name" hide={here} side={(m) => <RunButton label="Add to the team" icon="plus" aria={`Add ${m.name} to the team`} go={() => addMember(barn, m.id, key)} />} />
    </div>
  );
}
