"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { saveSearch } from "../actions/save-search";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export function SaveSearchButton({ find }: { find: string }) {
  const [s, save, saving] = useActionState<StoryState, FormData>(saveSearch, null);
  if (s?.ok) return <Said s={s} />;
  return <form action={save} className="grid gap-2 sm:justify-items-start"><input type="hidden" name="find" value={find} /><Button type="submit" icon="bookmark" disabled={saving}>Save this search</Button><Said s={s} /></form>;
}
