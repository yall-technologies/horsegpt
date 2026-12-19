import type { ReactNode } from "react";
import { Avatar, ButtonLink, initialsOf } from "@core/ui";

// Frame for every visitor page: the public card, then the invite ask.
export function DoorFrame({ name, sub, children }: { name: string; sub?: string; children?: ReactNode }) {
  return (
    <main className="mx-auto grid max-w-[680px] gap-5 px-4 py-8">
      <header className="flex items-center gap-4">
        <Avatar initials={initialsOf(name)} size={64} />
        <div><h1 className="text-[26px] font-bold leading-tight">{name}</h1>{sub && <p className="text-muted">{sub}</p>}</div>
      </header>
      {children}
      <JoinAsk />
    </main>
  );
}

export function JoinAsk() {
  return (
    <section className="grid gap-2 rounded-[16px] border border-line bg-soft p-4" aria-label="Join HorseGPT">
      <p className="font-semibold">See more on HorseGPT</p>
      <p className="text-[14.5px] text-muted">HorseGPT is invite-only. Ask a member for an invite to follow, message and post.</p>
      <ButtonLink href="/invite-only" variant="primary" className="justify-self-start">Ask for an invite</ButtonLink>
    </section>
  );
}

// Shown when the page isn't Public, doesn't exist, or the public door is switched off. Same words for all three.
export function MembersOnly() {
  return (
    <main className="mx-auto grid max-w-[680px] gap-5 px-4 py-8">
      <h1 className="text-[26px] font-bold">Only for members for now</h1>
      <p className="text-muted">This page isn&rsquo;t public. Members can see it on HorseGPT.</p>
      <JoinAsk />
    </main>
  );
}

export const placeLine = (city: string | null, state: string | null) => [city, state].filter(Boolean).join(", ");
