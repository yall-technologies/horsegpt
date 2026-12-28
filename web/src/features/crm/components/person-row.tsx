import Link from "next/link";
import { DeskForm } from "@core/desk/desk-form";
import { Badge } from "@core/ui/badge";
import { longDate } from "@/lib/care-dates";
import { keepPerson } from "../actions/keep-person";
import { nameShown, whatTheyAre, type Person } from "../domain/person";
import { stageName } from "../domain/stages";
import { ContactLinks } from "./contact-links";

export function PersonRow({ p, page }: { p: Person; page: string }) {
  const name = nameShown(p.name);
  return (
    <li className="grid gap-1 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 flex-1 text-[18px] long-text">{p.id ? <Link href={`/crm/person/${p.id}`} className="inline-flex min-h-12 items-center underline">{name}</Link> : name}</h3>
        {p.do_not_contact && <Badge tone="danger">Do not contact</Badge>}
      </div>
      <p className="text-muted long-text">{whatTheyAre(p)}. {stageName(p.stage)}.</p>
      {p.tags.length > 0 && <p className="text-[14.5px] long-text">Tags: {p.tags.join(", ")}</p>}
      {p.next_on && <p className="long-text">Follow up {longDate(p.next_on)}{p.next_what ? `: ${p.next_what}` : ""}</p>}
      <ContactLinks phone={p.phone} email={p.email} />
      {!p.id && p.member_id && <DeskForm action={keepPerson} submit="Keep on my list" variant="secondary" small hidden={{ page, member: p.member_id, stage: p.stage, source: p.source }} />}
    </li>
  );
}
