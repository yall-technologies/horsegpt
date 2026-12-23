import type { Metadata } from "next";
import { EmptyState, EntityChip, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadProDesk } from "../data/load-prodesk";
import { ClientForm } from "./client-form";

export const proDeskMetadata: Metadata = { title: "ProDesk" };

export async function ProDeskPage() {
  const data = await loadProDesk();
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-5">
      <PageHeader title="ProDesk" sub="Your clients, for vets, farriers, trainers and haulers" />
      {data.failed ? <ErrorState title="Your clients didn't load" body="Check your signal and try again." /> : null}
      {data.people.length > 0 ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-card">
          {data.people.map((p) => (
            <li key={p.id} className="px-4 py-3">
              <p className="font-semibold long-text">{p.handle ? `@${p.handle}` : "Member"}</p>
              <p className="text-[14px] text-muted">You are their {p.role}</p>
            </li>
          ))}
        </ul>
      ) : data.failed ? null : <EmptyState icon="user" title="No clients yet" className="py-4" />}
      {data.first && data.claimToken ? (
        <EntityChip role={data.first.role_kind === "trainer" ? "Trainer" : "Owner"} label={data.people[0]?.handle ?? "Client"} claimed={false} claimToken={data.claimToken} />
      ) : null}
      <ClientForm />
      <ReportBlock targetHref="/pro" />
    </div>
  );
}
