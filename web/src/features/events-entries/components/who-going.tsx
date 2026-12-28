import Link from "next/link";
import { Avatar } from "@core/ui/avatar";
import { EventForm } from "@/components/events/event-form";
import { inviteAction } from "../actions/invite";
import { showNameAction } from "../actions/show-name";
import type { EventMore } from "../data/event-more";
import { Section } from "./section";

type Person = { user_id: string; name: string; invited: boolean; going: boolean };

export function WhoGoing({ event, more, people, iAmGoing }: { event: { id: string; slug: string }; more: EventMore; people: Person[]; iAmGoing: boolean }) {
  const hidden = { slug: event.slug, event: event.id };
  const free = people.filter((p) => !p.going);
  return (
    <Section id="going" title="Who's going" sub={more.going > 0 ? `${more.going} ${more.going === 1 ? "person has" : "people have"} said they're going or entered.` : "Nobody has said they're going yet. Say so under Spectators, or enter."}>
      {more.on.names && more.friends.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="People you follow who are going">
          {more.friends.map((f) => (
            <li key={f.user_id} className="flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-1 pr-4"><Avatar initials={f.name.charAt(0)} />
              {f.handle ? <Link href={`/members/${f.handle}`} className="font-semibold no-underline">{f.name}</Link> : <span className="font-semibold">{f.name}</span>}
              <span className="text-[14px] text-muted">{f.how === "entered" ? "entered" : "going"}</span></li>
          ))}
        </ul>
      )}
      {more.on.names && iAmGoing && (
        <EventForm key={String(more.showName)} action={showNameAction} hidden={{ ...hidden, on: more.showName ? "0" : "1" }} inline size="sm" variant="ghost" submit={more.showName ? "Keep my name off this list" : "Show my name to people who follow me"} />
      )}
      <details className="rounded-[14px] border border-line bg-card px-4 py-1">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Invite people</summary>
        {free.length === 0 ? <p className="pb-3 text-muted">You can invite people you follow, and people who follow you.</p> : (
          <EventForm action={inviteAction} hidden={hidden} submit="Send invites" variant="secondary" className="pb-3">
            <ul className="grid max-h-72 gap-1 overflow-y-auto md:grid-cols-2">
              {free.map((p) => (
                <li key={p.user_id}><label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="to" value={p.user_id} disabled={p.invited} className="h-5 w-5 accent-teal" />{p.name}{p.invited && <span className="text-[14px] text-muted">invited</span>}</label></li>
              ))}
            </ul>
          </EventForm>
        )}
      </details>
    </Section>
  );
}
