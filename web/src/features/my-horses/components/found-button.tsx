"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { markFound } from "../actions/mark-found";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export function FoundButton({ animalId }: { animalId: string }) {
  const [s, found, saving] = useActionState<StoryState, FormData>(markFound, null);
  return <form action={found} className="grid gap-2"><input type="hidden" name="animal" value={animalId} /><Button type="submit" variant="primary" icon="check" disabled={saving}>{saving ? "Saving…" : "Horse is found"}</Button><Said s={s} /></form>;
}
