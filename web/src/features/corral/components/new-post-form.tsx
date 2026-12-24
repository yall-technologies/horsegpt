"use client";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@core/ui";
import { createPost, type PostState } from "../actions/create-post";
import { postRef, type SentPost } from "../domain/post-ref";
import { PostAsSwitcher, type ManagedPageOption, type TaggableEntityOption } from "./post-as-switcher";

type Props = { managedPages: readonly ManagedPageOption[]; connectedEntities: readonly TaggableEntityOption[] };

const NO_SIGNAL = "No signal, so your post may not have been shared. Tap Share again when you're back online. If you don't change it, it won't post twice.";
type FormState = PostState & Partial<SentPost>;

/** No signal or a dropped connection must not throw the form away with the words in it. */
async function shareOrKeep(before: FormState, form: FormData): Promise<FormState> {
  const mine = postRef(before, [...form.entries()], () => crypto.randomUUID());
  form.set("post_ref", mine.ref);
  try {
    return { ...(await createPost(before, form)), ...mine };
  } catch (e) {
    unstable_rethrow(e);
    return { ...mine, error: NO_SIGNAL, body: String(form.get("body") ?? ""), media: String(form.get("media_kind") ?? "none") };
  }
}

/** The post form. If a post doesn't save it says why and keeps what was typed. */
export function NewPostForm({ managedPages, connectedEntities }: Props) {
  const [state, share, sharing] = useActionState<FormState, FormData>(shareOrKeep, {});
  // React empties a form after its action runs, which put "Post as" back to the member. Sending it here keeps every choice.
  function send(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => share(form));
  }
  return (
    <form action={share} onSubmit={send} className="grid gap-3">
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
