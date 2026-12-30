import Link from "next/link";
import type { FollowRow } from "@/lib/data/social";
import type { Loaded } from "@core/data/safe";
import { initials } from "@/lib/social-core";
import { Avatar, EmptyState, Icon, Tabs } from "@core/ui";
import { LoadFailed } from "./states";

const KIND_WORD = { member: "Member", profile: "Page", animal: "Horse" } as const;

// Followers / following of one member (members/[handle]/followers and /following).
export function FollowList({ handle, name, which, list, total }: { handle: string; name: string; which: "followers" | "following"; list: Loaded<FollowRow>; total: number | null }) {
  const href = (r: FollowRow) => r.kind === "member" ? (r.handle ? `/members/${r.handle}` : "") : r.kind === "profile" ? (r.slug ? `/profiles/${r.slug}` : "") : `/horses/a-${r.id}`;
  return (
    <div className="mx-auto grid max-w-[680px] gap-1">
      <Link href={`/members/${handle}`} className="mb-1 inline-flex min-h-12 items-center gap-1 justify-self-start font-semibold"><Icon name="chevronLeft" size={18} />{name}</Link>
      <h1 className="mb-1">{which === "followers" ? `Who follows ${name}` : `Who ${name} follows`}</h1>
      <Tabs label="Followers or following" current={which} items={[
        { key: "followers", label: "Followers", href: `/members/${handle}/followers` },
        { key: "following", label: "Following", href: `/members/${handle}/following` },
      ]} />
      {list.state === "missing" ? (
        <EmptyState icon="user" title="Follower lists aren't switched on yet" body="Nothing to do now." />
      ) : list.state === "error" ? (
        <LoadFailed what="this list" href={`/members/${handle}/${which}`} />
      ) : list.rows.length === 0 ? (
        <EmptyState icon="user" title={which === "followers" ? "No followers you can see" : "Not following anyone you can see"}
          body="Private follows and young riders you aren't connected to aren't listed." />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label={which === "followers" ? "Followers" : "Following"}>
          {list.rows.map((r) => {
            const to = href(r);
            const inner = (
              <>
                <Avatar initials={initials(r.name ?? "?")} size={44} />
                <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]">
                  <span className="truncate font-semibold">{r.name ?? "Member"}</span>
                  <span className="text-[14.5px] text-muted">{KIND_WORD[r.kind]}</span>
                </span>
                {to && <Icon name="chevronRight" size={18} className="text-muted" />}
              </>
            );
            return (
              <li key={`${r.kind}-${r.id}`}>
                {to ? <Link href={to} className="flex min-h-[72px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">{inner}</Link>
                  : <div className="flex min-h-[72px] items-center gap-3 px-4 py-3">{inner}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {list.rows.length > 0 && total != null && total > list.rows.length && (
        <p className="mt-2 text-[15px] text-muted">Private follows and young riders you aren&apos;t connected to aren&apos;t listed.</p>
      )}
    </div>
  );
}
