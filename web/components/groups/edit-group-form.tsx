"use client";
import { useActionState, useId } from "react";
import { updateGroupAction, type FormState } from "@/app/(app)/groups/actions";
import { GROUP_NAME_MAX } from "@/lib/groups-core";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { GroupFields, type GroupStart } from "./group-fields";

/** For the group's owner and admins: change its name, what it says and how people join. */
export function EditGroupForm({ id: group, slug, name, start }: { id: string; slug: string; name: string; start: GroupStart }) {
  const [s, run, pending] = useActionState<FormState, FormData>(updateGroupAction, {});
  const id = useId();
  return (
    <details className="border-t border-line pt-1">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Change group details</summary>
      <form onSubmit={keepTyped(run)} className="grid gap-5 pt-2">
        <input type="hidden" name="group" value={group} /><input type="hidden" name="slug" value={slug} />
        <div className="field">
          <label htmlFor={`${id}-name`}>Group name</label>
          <input id={`${id}-name`} name="name" defaultValue={name} required minLength={2} maxLength={GROUP_NAME_MAX} className="input" autoComplete="off" />
        </div>
        <GroupFields start={start} />
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        {s.done && <p role="status" className="font-semibold text-ok">{s.note}</p>}
        <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Saving…" : "Save changes"}</Button>
      </form>
    </details>
  );
}
