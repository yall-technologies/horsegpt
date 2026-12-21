import type { ReactNode } from "react";
import { DynamicFields } from "@core/ui/dynamic-fields";
import { EntityChip } from "@core/ui/entity-chip";
import type { EntityChipRole } from "@core/graph/entity-types";

export function EntityShell({
  entityType, entityUuid, scopeOrgUuid, title, role = "Horse", claimed = false, claimToken, children,
}: {
  entityType: string;
  entityUuid: string;
  scopeOrgUuid?: string | null;
  title: string;
  role?: EntityChipRole;
  claimed?: boolean;
  claimToken?: string | null;
  children?: ReactNode;
}) {
  return (
    <section className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <EntityChip role={role} label={title} claimed={claimed} claimToken={claimToken} />
      {children}
      {entityUuid ? <DynamicFields entityType={entityType} entityUuid={entityUuid} scopeOrgUuid={scopeOrgUuid} /> : null}
    </section>
  );
}
