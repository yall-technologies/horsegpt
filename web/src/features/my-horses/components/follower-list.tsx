"use client";
import Link from "next/link";
import { useActionState } from "react";
import { fmtDay } from "@/lib/care-dates";
import { ConfirmButton, buttonClass } from "@core/ui";
import { removeFollower } from "../actions/remove-follower";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

type Follower = { user_id: string; name: string; followed_at: string };
const DAY = "2000-01-01".length;

export function FollowerList({ animalId, followers }: { animalId: string; followers: Follower[] }) {
  const [s, remove, removing] = useActionState<StoryState, FormData>(removeFollower, null);
  return (
    <div className="grid gap-3">
      <Said s={s} />
      {followers.length === 0 && <p>Nobody follows this horse yet.</p>}
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card empty:hidden" data-testid="followers">
        {followers.map((f) => (
          <li key={f.user_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
            <span className="long-text"><Link href={`/messages/new?to=${f.user_id}`} className="inline-flex min-h-11 items-center font-semibold underline" aria-label={`Message ${f.name}`}>{f.name}</Link> <span className="text-muted">since {fmtDay(f.followed_at.slice(0, DAY))}</span></span>
            <form action={remove}><input type="hidden" name="animal" value={animalId} /><input type="hidden" name="user" value={f.user_id} /><ConfirmButton className={buttonClass("secondary")} label="Take off" confirmLabel="Tap again to take off" aria={`Take off ${f.name}`} disabled={removing} /></form>
          </li>
        ))}
      </ul>
    </div>
  );
}
