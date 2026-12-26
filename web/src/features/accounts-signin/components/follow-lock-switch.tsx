import { Button } from "@core/ui";
import { setFollowLock } from "../actions/set-follow-lock";
import type { FollowLock } from "../domain/parent-links";
import { CareForm } from "./care-form";

/** How many follow a teen, and the parent's stop on new ones. */
export function FollowLockSwitch({ lock }: { lock: FollowLock }) {
  return (
    <div className="grid gap-2 border-t border-line px-4 py-3">
      <p className="text-[15px]"><span className="font-semibold tabular-nums">{lock.followers}</span> <span>followers</span>, <span>follows</span> <span className="font-semibold tabular-nums">{lock.following}</span></p>
      <CareForm action={setFollowLock} fields={{ teen: lock.teen, on: lock.locked ? "no" : "yes" }}>
        <p className="text-[15px] text-muted">{lock.locked ? "New follows are stopped, both ways: people, their pages and their horses. People already following stay, and you can still follow them." : "They can follow people, and people can follow them, their pages and their horses."}</p>
        <Button type="submit" className="w-full sm:w-auto sm:justify-self-start" aria-label={`${lock.locked ? "Allow new follows" : "Stop new follows"}: ${lock.name}`}>{lock.locked ? "Allow new follows" : "Stop new follows"}</Button>
      </CareForm>
    </div>
  );
}
