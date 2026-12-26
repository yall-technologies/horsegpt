"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { removeVideoLink } from "../actions/remove-video-link";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

/** Takes a linked video off the horse. */
export function RemoveVideoLink({ id, what }: { id: string; what: string }) {
  const [s, remove, busy] = useActionState<StoryState, FormData>(removeVideoLink, null);
  return <form action={remove} className="grid gap-2 px-4 pb-4"><input type="hidden" name="video" value={id} /><Button type="submit" disabled={busy} aria-label={`Remove video ${what}`} className="justify-self-start">Remove video</Button><Said s={s} /></form>;
}
