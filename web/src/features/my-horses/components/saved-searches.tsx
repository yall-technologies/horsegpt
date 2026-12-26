"use client";
import Link from "next/link";
import { useActionState } from "react";
import { ConfirmButton, Icon } from "@core/ui";
import { removeList } from "../actions/remove-list";
import type { HorseList } from "../domain/horse-list";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export function SavedSearches({ searches }: { searches: HorseList[] }) {
  const [s, remove, busy] = useActionState<StoryState, FormData>(removeList, null);
  if (!searches.length) return null;
  return (
    <section aria-labelledby="saved-searches" className="grid gap-2">
      <h2 id="saved-searches" className="text-[17px]">Saved searches</h2>
      <ul className="flex flex-wrap gap-2">
        {searches.map((l) => (
          <li key={l.id} className="flex items-center rounded-full border border-line bg-card pl-4">
            <Link href={`/horses?q=${encodeURIComponent(l.find ?? "")}`} className="inline-flex min-h-11 items-center font-semibold">{l.name}</Link>
            <form action={remove}><input type="hidden" name="list" value={l.id} />
              <ConfirmButton label={<Icon name="close" size={16} />} confirmLabel="Tap again to remove" aria={`Remove the search ${l.name}`} disabled={busy} className="grid min-h-11 min-w-11 place-items-center px-3 text-muted" /></form>
          </li>
        ))}
      </ul>
      {s && !s.ok && <Said s={s} />}
    </section>
  );
}
