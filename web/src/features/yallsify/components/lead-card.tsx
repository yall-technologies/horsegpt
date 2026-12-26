import Link from "next/link";
import { dayOf } from "@core/desk/days";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import type { Lead } from "../data/leads";
import { callHref, phoneWords } from "../domain/phone";
import { LeadButtons } from "./lead-buttons";

const STATE = { new: "New", kept: "Kept", junk: "Junk" } as const;

export const LeadCard = ({ lead, page, tz }: { lead: Lead; page: string; tz: string }) => (
  <Card className="grid gap-2">
    <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-[19px] long-text">{lead.name}</h2><Badge tone={lead.status === "kept" ? "ok" : "neutral"}>{STATE[lead.status]}</Badge></div>
    <p className="text-[14.5px] text-muted long-text">{dayOf(lead.created_at, tz)}{lead.about ? `. About: ${lead.about}` : ""}</p>
    <p className="whitespace-pre-wrap long-text">{lead.message}</p>
    <p className="flex flex-wrap gap-x-5">
      {lead.phone && <a href={callHref(lead.phone)} className="inline-flex min-h-12 items-center">Call {phoneWords(lead.phone)}</a>}
      {lead.email && <a href={`mailto:${encodeURI(lead.email)}`} className="inline-flex min-h-12 items-center long-text">{lead.email}</a>}
    </p>
    <p className="text-[14.5px] text-muted">{lead.may_contact ? "Said yes to news and offers." : "Didn't tick the box for news and offers. Keep saves them as answer only."}</p>
    {lead.status === "kept" && <Link href={`/crm?page=${page}`} className="inline-flex min-h-12 items-center justify-self-start">Open the contact list</Link>}
    <LeadButtons lead={lead} />
  </Card>
);
