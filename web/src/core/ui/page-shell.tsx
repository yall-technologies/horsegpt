import Link from "next/link";
import type { ReactNode } from "react";
import Image from "next/image";
import { Avatar, initialsOf } from "@core/ui/avatar";
import { Badge } from "@core/ui/badge";
import { DynamicFields } from "@core/ui/dynamic-fields";
import { EntityChip } from "@core/ui/entity-chip";
import { PageFollowActions } from "@core/ui/page-follow-actions";
import { Tabs } from "@core/ui/tabs";
import type { EntityChipRole } from "@core/graph/entity-types";

export const PAGE_SHELL_TABS = [
  { key: "wall", label: "Wall / Posts" },
  { key: "about", label: "About" },
  { key: "connections", label: "Connections" },
  { key: "records", label: "Media / Records" },
] as const;

export type PageShellTabKey = (typeof PAGE_SHELL_TABS)[number]["key"];

const AVATAR_SIZE_PX = 88;
const COVER_WIDTH_PX = 1200;
const COVER_HEIGHT_PX = 240;

export function parsePageShellTab(raw: string | undefined): PageShellTabKey {
  const found = PAGE_SHELL_TABS.find((t) => t.key === raw);
  return found ? found.key : "wall";
}

function initialsFromTitle(title: string): string {
  const parts = title.trim().split(/\s+/).filter(Boolean);
  return initialsOf(parts[0], parts[1] ?? parts[0]?.slice(1));
}

export function PageShell({
  entityType,
  entityUuid,
  scopeOrgUuid,
  title,
  subtitle,
  entityPill,
  role = "Horse",
  claimed = false,
  verified = false,
  claimToken,
  coverUrl,
  avatarUrl,
  followerCount = 0,
  memberCount,
  canonicalHref,
  activeTab = "wall",
  followSlot,
  wallContent,
  aboutContent,
  connectionsContent,
  recordsContent,
  children,
}: {
  entityType: string;
  entityUuid: string;
  scopeOrgUuid?: string | null;
  title: string;
  subtitle?: string | null;
  entityPill: string;
  role?: EntityChipRole;
  claimed?: boolean;
  verified?: boolean;
  claimToken?: string | null;
  coverUrl?: string | null;
  avatarUrl?: string | null;
  followerCount?: number;
  memberCount?: number | null;
  canonicalHref: string;
  activeTab?: PageShellTabKey;
  followSlot?: ReactNode;
  wallContent?: ReactNode;
  aboutContent?: ReactNode;
  connectionsContent?: ReactNode;
  recordsContent?: ReactNode;
  children?: ReactNode;
}) {
  const tabItems = PAGE_SHELL_TABS.map((t) => ({
    key: t.key,
    label: t.label,
    href: t.key === "wall" ? canonicalHref : `${canonicalHref}?tab=${t.key}`,
  }));

  const panelMap: Record<PageShellTabKey, ReactNode> = {
    wall: wallContent ?? (
      <section className="rounded-[16px] border border-line bg-card p-5 text-muted">
        No posts on this wall yet.
      </section>
    ),
    about: aboutContent ?? (
      <section className="rounded-[16px] border border-line bg-card p-5 text-muted">
        No additional details listed yet.
      </section>
    ),
    connections: connectionsContent ?? (
      <section className="rounded-[16px] border border-line bg-card p-5 text-muted">
        No linked horses, people, or farms listed yet.
      </section>
    ),
    records: recordsContent ?? (
      <section className="rounded-[16px] border border-line bg-card p-5 text-muted">
        No media or records on file yet.
      </section>
    ),
  };

  return (
    <article className="mx-auto grid max-w-[1000px] gap-5">
      <header className="overflow-hidden rounded-[16px] border border-line bg-card">
        <div className="relative h-[160px] w-full bg-soft md:h-[220px]">
          {coverUrl ? (
            <Image
              src={coverUrl}
              alt={`${title} cover`}
              width={COVER_WIDTH_PX}
              height={COVER_HEIGHT_PX}
              unoptimized
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-full w-full bg-gradient-to-r from-teal-soft via-soft to-gold-soft"
            />
          )}
        </div>

        <div className="grid gap-4 px-4 pb-5 pt-4 md:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <div className="-mt-12 shrink-0 rounded-full border-4 border-card bg-card shadow-sm">
                <Avatar
                  initials={initialsFromTitle(title)}
                  src={avatarUrl}
                  size={AVATAR_SIZE_PX}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[24px] font-bold leading-tight text-ink long-text">
                    {title}
                  </h1>
                  <Badge tone="teal">{entityPill}</Badge>
                  {verified ? <Badge tone="ok">Verified</Badge> : null}
                  <Badge tone={claimed ? "ok" : "warn"}>
                    {claimed ? "Claimed" : "Unclaimed"}
                  </Badge>
                </div>
                {subtitle ? (
                  <p className="mt-1 text-[15px] text-muted">{subtitle}</p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {followSlot ?? (
                <PageFollowActions
                  entityUuid={entityUuid}
                  entityTitle={title}
                  initialFollowers={followerCount}
                />
              )}
              {memberCount != null ? (
                <span className="text-[14px] text-muted num">
                  {memberCount.toLocaleString()} {memberCount === 1 ? "member" : "members"}
                </span>
              ) : null}
            </div>
          </div>

          <EntityChip
            role={role}
            label={title}
            claimed={claimed}
            claimToken={claimToken}
          />
        </div>
            <Link href={`/id/${entityUuid}`} className="sr-only">Permalink</Link>
      </header>

      <Tabs label={`${title} sections`} items={tabItems} current={activeTab} />

      <div className="grid gap-5">
        {panelMap[activeTab]}
        {children}
        {entityUuid ? (
          <DynamicFields
            entityType={entityType}
            entityUuid={entityUuid}
            scopeOrgUuid={scopeOrgUuid}
          />
        ) : null}
      </div>
    </article>
  );
}
