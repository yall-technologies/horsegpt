import type { Metadata } from "next";
import { ButtonLink, EntityChip, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadOffice } from "../data/load-office";
import { FlyerForm } from "./flyer-form";
import { ShowNumbers } from "./show-numbers";

export const showOfficeMetadata: Metadata = { title: "ShowOffice" };

export async function ShowOfficePage() {
  const data = await loadOffice();
  const entityUuid = data.show?.event_uuid ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PageHeader title="ShowOffice" sub="Run your show from one screen" />
      {data.failed ? (
        <ErrorState title="Couldn't load ShowOffice" body="Check your signal and try again." />
      ) : null}
      <EntityShell
        entityType={data.show ? "event_show" : "person"}
        entityUuid={entityUuid}
        title={data.flyer.title || "Your show"}
        role="Producer"
        claimed={data.show?.claim_status === "claimed"}
        claimToken={data.claimToken}
      >
        {data.show ? (
          <p className="text-[15px]">{data.flyer.town} · {data.flyer.startsOn} · {data.flyer.classes.join(", ") || "No classes yet"}</p>
        ) : (
          <p className="text-[15px] text-muted">Paste your flyer to start your first show.</p>
        )}
      </EntityShell>
      {data.show ? (
        <EntityChip role="Producer" label={data.flyer.title || data.show.title} claimed={data.show.claim_status === "claimed"} claimToken={data.claimToken} />
      ) : null}
      <FlyerForm />
      {data.show ? <ShowNumbers data={data} /> : null}
      <ButtonLink href="/showoffice/gate">Open the gate</ButtonLink>
      <ReportBlock targetHref="/showoffice" />
    </div>
  );
}
