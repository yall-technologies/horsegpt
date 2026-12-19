"use client";
import { useId, useState } from "react";
import { peekMember, type Peek } from "./peek-action";
import { FollowMemberButton } from "../settings/toggle-forms";
import { ButtonLink } from "@core/ui";

// A tapped @name opens a small card with the member's page, Follow and Message (walkthrough 233).
export function HandlePeek({ handle }: { handle: string }) {
  const id = useId();
  const [peek, setPeek] = useState<Peek | undefined>(undefined);
  const slug = handle.replace(/^@/, "");
  return (
    <>
      <button type="button" popoverTarget={id} className="font-semibold text-teal-dark underline-offset-2 hover:underline"
        onClick={() => { if (peek === undefined) void peekMember(slug).then(setPeek); }}>
        {handle}
      </button>
      <span id={id} popover="auto" role="dialog" aria-label={`About ${handle}`}
        className="m-auto w-[min(92vw,340px)] rounded-[16px] border border-line bg-card p-4 text-ink shadow-lg">
        {peek === undefined ? <span className="text-muted">Loading…</span>
          : peek === null ? <span>We couldn&rsquo;t find {handle}.</span>
          : (
            <span className="grid gap-3">
              <span><span className="block font-semibold">{peek.name}</span>{peek.place && <span className="block text-[14.5px] text-muted">{peek.place}</span>}</span>
              <span className="flex flex-wrap gap-2">
                <ButtonLink href={`/members/${slug}`} size="sm" variant="secondary">View page</ButtonLink>
                {!peek.self && <FollowMemberButton userId={peek.userId} following={peek.following} name={peek.name} back={`/members/${slug}`} />}
                {!peek.self && peek.canMessage && <ButtonLink href={`/messages/new?to=${peek.userId}`} size="sm" icon="envelope">Message</ButtonLink>}
              </span>
            </span>
          )}
      </span>
    </>
  );
}
