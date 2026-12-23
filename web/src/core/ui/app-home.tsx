import type { ReactNode } from "react";
import { DynamicFields } from "@core/ui/dynamic-fields";
import { EntityChip } from "@core/ui/entity-chip";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import type { EntityChipRole } from "@core/graph/entity-types";

type HomeData = {
  animalUuid: string; title: string; claimed: boolean; claimToken: string | null;
  rows: { id: string; label: string }[]; error: string | null;
};

// "Name · detail" from the loader becomes a bold line with a quiet line under it.
function RowText({ label }: { label: string }) {
  const [main, ...rest] = label.split(" · ");
  return (
    <>
      <p className="font-semibold long-text">{main}</p>
      {rest.length ? <p className="text-[14px] text-muted long-text">{rest.join(" · ")}</p> : null}
    </>
  );
}

// The home screen every small app shares: title, what is on file, then the app's own form and tools.
export function AppHome({ title, sub, data, entityType, role, headingLevel = 1, children }: {
  title: string; sub: string; data: HomeData; entityType: string; role: EntityChipRole; headingLevel?: 1 | 2; children?: ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-5">
      {headingLevel === 1 ? <PageHeader title={title} sub={sub} /> : <h2 className="text-[20px]">{title}</h2>}
      {data.error ? <ErrorState title={`${title} didn't load`} body="Check your signal and try again." /> : null}
      {data.rows.length > 0 ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-card">
          {data.rows.map((row) => <li key={row.id} className="px-4 py-3"><RowText label={row.label} /></li>)}
        </ul>
      ) : null}
      {!data.claimed && data.claimToken ? <EntityChip role={role} label={data.title} claimed={false} claimToken={data.claimToken} /> : null}
      {children}
      {data.animalUuid ? <DynamicFields entityType={entityType} entityUuid={data.animalUuid} /> : null}
    </div>
  );
}
