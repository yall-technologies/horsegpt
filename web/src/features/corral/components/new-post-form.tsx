"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { createPost, type PostState } from "../actions/create-post";
import { PostAsSwitcher, type ManagedPageOption, type TaggableEntityOption } from "./post-as-switcher";

type Props = { managedPages: readonly ManagedPageOption[]; connectedEntities: readonly TaggableEntityOption[] };

/** The post form. If a post doesn't save it says why and keeps what was typed. */
export function NewPostForm({ managedPages, connectedEntities }: Props) {
  const [state, share, sharing] = useActionState<PostState, FormData>(createPost, {});
  return (
    <form action={share} className="grid gap-3">
      {state.error && <p role="alert" className="error-box">{state.error}</p>}
      <PostAsSwitcher managedPages={managedPages} connectedEntities={connectedEntities} />
      <label htmlFor="body">Post</label>
      <textarea id="body" name="body" required defaultValue={state.body} className="input min-h-12" />
      <label htmlFor="media_kind">Media</label>
      <select key={state.media} id="media_kind" name="media_kind" defaultValue={state.media} className="input min-h-12">
        <option value="none">Text only</option>
        <option value="photo">Photo</option>
        <option value="video">Video</option>
      </select>
      <Button type="submit" variant="primary" disabled={sharing}>{sharing ? "Sharing…" : "Share"}</Button>
    </form>
  );
}
