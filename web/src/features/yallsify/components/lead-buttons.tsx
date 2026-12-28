import { DeskForm } from "@core/desk/desk-form";
import { setLead } from "../actions/set-lead";
import type { Lead } from "../data/leads";

export const LeadButtons = ({ lead }: { lead: Lead }) => (
  <div className="flex flex-wrap items-start gap-2">
    {lead.status === "new" && <DeskForm action={setLead} submit="Keep" small hidden={{ lead: lead.id, to: "kept" }} />}
    {lead.status === "junk"
      ? <DeskForm action={setLead} submit="Not junk" variant="secondary" small hidden={{ lead: lead.id, to: "new" }} />
      : <DeskForm action={setLead} submit="Junk" variant="danger" small hidden={{ lead: lead.id, to: "junk" }} />}
  </div>
);
