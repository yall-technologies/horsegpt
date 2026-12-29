"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import type { ChildState } from "../actions/add-child-action";
import { releaseChildAction } from "../actions/release-child-action";
import { updateChildAction } from "../actions/update-child-action";
import { RemoveChild } from "./remove-child";
import type { Child } from "../domain/parent-data-shared";

const NAME_MAX = 60;

function Answer({ s }: { s: ChildState }) {
  if (s.error) return <p role="alert" className="error-box">{s.error}</p>;
  return s.done ? <p role="status" className="font-semibold text-ok long-text">{s.done}</p> : null;
}

/** What a parent can change for one child: the name, and an account of their own from 13. */
export function ChildSettings({ child }: { child: Child }) {
  const [saved, save, saving] = useActionState<ChildState, FormData>(updateChildAction, {});
  const [released, release, releasing] = useActionState<ChildState, FormData>(releaseChildAction, {});
  const id = child.child_id;
  return (
    <details>
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Change {child.first_name}&rsquo;s details</summary>
      <div className="grid gap-5 pt-2">
        <form onSubmit={keepTyped(save)} className="grid gap-3">
          <input type="hidden" name="child" value={id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="field"><label htmlFor={`f-${id}`}>First name</label><input id={`f-${id}`} name="first" defaultValue={child.first_name} className="input" required maxLength={NAME_MAX} autoComplete="off" /></div>
            <div className="field"><label htmlFor={`l-${id}`}>Last name</label><input id={`l-${id}`} name="last" defaultValue={child.last_name} className="input" required maxLength={NAME_MAX} autoComplete="off" /></div>
          </div>
          <Answer s={saved} />
          <Button type="submit" disabled={saving} className="w-full sm:w-auto sm:justify-self-start">{saving ? "Saving…" : "Save"}</Button>
        </form>
        {child.can_move && (
          <form onSubmit={keepTyped(release)} className="grid gap-3 border-t border-line pt-4">
            <input type="hidden" name="child" value={id} />
            <div className="field">
              <label htmlFor={`e-${id}`}>Give {child.first_name} their own account</label>
              <input id={`e-${id}`} name="email" type="email" className="input" required autoComplete="off" placeholder="Their email" aria-describedby={`h-${id}`} />
              <p id={`h-${id}`} className="hint">They&rsquo;re 13 or older, so they can sign in themselves. We email them an invite. Nothing changes until they use it.</p>
            </div>
            <Answer s={released} />
            <Button type="submit" disabled={releasing} className="w-full sm:w-auto sm:justify-self-start">{releasing ? "Sending…" : "Send the invite"}</Button>
          </form>
        )}
        <RemoveChild child={id} name={child.first_name} />
      </div>
    </details>
  );
}
