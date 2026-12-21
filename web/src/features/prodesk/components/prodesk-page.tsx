import type { Metadata } from "next";
import { EntityChip, EntityShell, PageHeader, ReportBlock } from "@core/ui";
import { clientsForRole, unclaimedCount } from "../domain/client-desk";

export const proDeskMetadata: Metadata = { title: "ProDesk" };

const CLIENT = "77777777-7777-4777-8777-777777777777";

export function ProDeskPage() {
  const rows = [
    { clientUuid: CLIENT, roleKind: "farrier" as const, claimed: false },
    { clientUuid: "88888888-8888-4888-8888-888888888888", roleKind: "vet" as const, claimed: true },
  ];
  const open = unclaimedCount(rows);
  const farriers = clientsForRole(rows, "farrier");
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="ProDesk" sub="Client desk for vets, farriers, trainers, and haulers." />
      <EntityShell entityType="person" entityUuid={CLIENT} title="Barn client" role="Owner" claimed={false} claimToken="lane2proclaim">
        <p className="text-[15px]">Unclaimed clients: {open}. Farrier rows: {farriers.length}.</p>
      </EntityShell>
      <EntityChip role="Trainer" label="Traveling trainer" claimed={false} claimToken="lane2proclaim" />
      <ReportBlock targetHref="/pro" />
    </div>
  );
}
