import { Fold } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { siteLeads } from "../data/leads";
import { LeadCard } from "./lead-card";

export async function LeadList({ page, site, tz }: { page: string; site?: string; tz: string }) {
  const leads = await siteLeads(page, site);
  const real = leads.rows.filter((l) => l.status !== "junk"), junk = leads.rows.filter((l) => l.status === "junk");
  return (
    <>
      <Listing state={leads.state} count={real.length} what="Your messages" icon="profiles" empty="No messages yet" hint="Turn on the contact form under Edit and open your website. Messages land here.">
        <ul className="grid gap-3">{real.map((l) => <li key={l.id}><LeadCard lead={l} page={page} tz={tz} /></li>)}</ul>
      </Listing>
      {junk.length > 0 && <Fold title={`Junk (${junk.length})`}><ul className="grid gap-3">{junk.map((l) => <li key={l.id}><LeadCard lead={l} page={page} tz={tz} /></li>)}</ul></Fold>}
    </>
  );
}
