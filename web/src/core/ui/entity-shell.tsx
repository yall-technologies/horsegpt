import type { ReactNode } from "react";
import { Avatar, initialsOf } from "@core/ui/avatar";
import { Badge } from "@core/ui/badge";
import { DynamicFields } from "@core/ui/dynamic-fields";
import { EntityChip } from "@core/ui/entity-chip";
import type { EntityChipRole } from "@core/graph/entity-types";

const COMPACT_AVATAR_PX = 52;

function initialsFromTitle(title: string): string {
  const parts = title.trim().split(/\s+/).filter(Boolean);
  return initialsOf(parts[0], parts[1] ?? parts[0]?.slice(1));
}

// Who or what this screen is about: a plain header row, then the page's own groups straight on the canvas.
export function EntityShell({
  entityType,
  entityUuid,
  scopeOrgUuid,
  title,
  subtitle,
  role = "Horse",
  claimed = false,
  verified = false,
  claimToken,
  avatarUrl,
  followerCount,
  memberCount,
  children,
}: {
  entityType: string;
  entityUuid: string;
  scopeOrgUuid?: string | null;
  title: string;
  subtitle?: string | null;
  role?: EntityChipRole;
  claimed?: boolean;
  verified?: boolean;
  claimToken?: string | null;
  avatarUrl?: string | null;
  followerCount?: number;
  memberCount?: number | null;
  children?: ReactNode;
}) {
  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar initials={initialsFromTitle(title)} src={avatarUrl} size={COMPACT_AVATAR_PX} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[18px] font-bold text-ink long-text">{title}</p>
              {verified ? <Badge tone="ok">Verified</Badge> : null}
            </div>
            <p className="text-[14px] text-muted">{subtitle ?? role}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {followerCount != null ? (
            <span className="text-[14px] text-muted num">
              {followerCount.toLocaleString()} {followerCount === 1 ? "follower" : "followers"}
            </span>
          ) : null}
          {memberCount != null ? (
            <span className="text-[14px] text-muted num">
              {memberCount.toLocaleString()} {memberCount === 1 ? "member" : "members"}
            </span>
          ) : null}
        </div>
      </div>

      {!claimed && claimToken ? <EntityChip role={role} label={title} claimed={claimed} claimToken={claimToken} /> : null}
      {children}
      {entityUuid ? (
        <DynamicFields
          entityType={entityType}
          entityUuid={entityUuid}
          scopeOrgUuid={scopeOrgUuid}
        />
      ) : null}
    </section>
  );
}
