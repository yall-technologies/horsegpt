"use client";
import { ActionForm } from "@/components/breeding/action-form";
import { PersonPicker } from "@/components/people/person-picker";
import { addWatcher } from "../actions/add-watcher";

type Find = NonNullable<Parameters<typeof PersonPicker>[0]["find"]>;

export function WatchAdd({ breedingId, find }: { breedingId: string; find: Find }) {
  return (
    <ActionForm action={addWatcher} submit="Add to her watch" icon="plus" hidden={{ breeding: breedingId }} variant="secondary">
      <PersonPicker idPrefix="watcher" label="Add someone by name" fieldName="person" find={find}
        hint="You both need to follow each other first. Type a name, then tap the person." />
    </ActionForm>
  );
}
