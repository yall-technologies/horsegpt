import Link from "next/link";
import { ButtonLink } from "@core/ui";
import type { ChatPerson } from "../../domain/types";

export function PeopleList({ people }: { people: ChatPerson[] }) {
  return (
    <section aria-labelledby="people" className="grid gap-2">
      <h2 id="people" className="text-[19px]">{people.length === 1 ? "1 person" : `${people.length} people`}</h2>
      <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
        {people.map((p) => (
          <li key={p.user_id} className="flex min-h-14 items-center gap-3 px-4 py-2">
            <span className="min-w-0 flex-1">{p.handle ? <Link href={`/members/${p.handle}`} className="font-semibold text-ink">{p.name}</Link> : <span className="font-semibold">{p.name}</span>}<span className="block text-[14px] text-muted">{p.is_me ? "You" : p.role}</span></span>
            {p.can_message && !p.is_me ? <ButtonLink href={`/messages/new?to=${p.user_id}`} size="sm" icon="envelope">Message</ButtonLink> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
