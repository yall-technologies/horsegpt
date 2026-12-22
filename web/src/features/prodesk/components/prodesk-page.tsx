import type { Metadata } from "next";
import { EmptyState, EntityChip, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadProDesk } from "../data/load-prodesk";
import { ClientForm } from "./client-form";

export const proDeskMetadata: Metadata = { title: "ProDesk" };

export async function ProDeskPage() {
  const data = await loadProDesk();
  const entityUuid = data.first?.client_uuid ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="ProDesk" sub="Client desk for vets, farriers, trainers, and haulers." />
      {data.failed ? (
        <ErrorState title="Couldn't load ProDesk" body="Live client rows didn't load. Refresh and try again." />
      ) : null}
      <EntityShell
        entityType="person"
        entityUuid={entityUuid}
        title={data.first ? data.first.role_kind : "ProDesk"}
        role="Owner"
        claimed={data.first?.claim_status === "claimed"}
        claimToken={data.claimToken}
      >
        {data.clients.length ? (
          <p className="text-[15px]">Unclaimed clients: {data.open}. Farrier rows: {data.farriers.length}.</p>
        ) : (
          <EmptyState title="No clients yet" body="Add a vet, farrier, trainer, or hauler client." />
        )}
      </EntityShell>
      {data.first ? (
        <EntityChip role={data.first.role_kind === "trainer" ? "Trainer" : "Owner"} label={data.first.client_uuid} claimed={data.first.claim_status === "claimed"} claimToken={data.claimToken} />
      ) : null}
      <ClientForm />
      <ReportBlock targetHref="/pro" />
    </div>
  );
}
