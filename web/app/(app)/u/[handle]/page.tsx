import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { canonicalPathFor, normalizeSlug } from "@core/graph/canonical-slugs";
import { resolveCanonicalSlug } from "@core/graph/resolve-canonical-slug";
import { Card, EmptyState, PageShell, parsePageShellTab } from "@core/ui";
import { FollowMemberButton } from "@/components/social/toggle-forms";
import { getMe } from "@core/supabase/server";
import { resolveMemberRef } from "@/lib/data/handles";
import { getMemberProfile, getRelation, listMemberPosts } from "@/lib/data/social";

export const metadata: Metadata = { title: "Person" };

export default async function CanonicalPersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { handle } = await params;
  const sp = await searchParams;
  const decision = await resolveCanonicalSlug("person", handle);
  if (decision.action === "redirect") {
    permanentRedirect(decision.location);
  }

  const activeHandle = decision.action === "render" ? decision.canonicalSlug : normalizeSlug(handle);
  if (!activeHandle) notFound();

  const tab = parsePageShellTab(sp.tab);
  const canonicalHref = canonicalPathFor("person", activeHandle);
  const userId = await resolveMemberRef(activeHandle);
  if (!userId) notFound();

  const me = await getMe();
  const self = me?.userId === userId;
  const [prof, posts, rel] = await Promise.all([getMemberProfile(userId), listMemberPosts(userId), self ? null : getRelation(userId)]);
  const member = prof.rows[0];
  if (!member) notFound();

  const location = [member.city, member.residence_state].filter(Boolean).join(", ");
  const entityUuid = decision.action === "render" ? decision.thingUuid : userId;

  return (
    <PageShell
      entityType="person"
      entityUuid={entityUuid}
      title={member.display_name}
      subtitle={location || `@${activeHandle}`}
      entityPill="Person"
      role="Rider"
      claimed
      verified
      followerCount={member.followers ?? 0}
      canonicalHref={canonicalHref}
      activeTab={tab}
      followSlot={rel && !rel.blocked
        ? <FollowMemberButton userId={userId} following={rel.i_follow} name={member.display_name} back={`/u/${activeHandle}`} />
        : null}
      wallContent={
        posts.rows.length > 0 ? (
          <ul className="grid gap-3">
            {posts.rows.map((post) => (
              <li key={post.id} className="rounded-[16px] border border-line bg-card p-4">
                <p className="text-[15px] text-ink long-text">{post.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon="newsfeed" title="No posts yet" body={`${member.display_name} has not shared any wall posts yet.`} />
        )
      }
      aboutContent={
        <Card>
          <p className="text-[15px] text-ink">@{activeHandle}</p>
          {member.competes_as ? <p className="mt-1 text-[14px] text-muted">Competes as {member.competes_as}</p> : null}
          {location ? <p className="mt-1 text-[14px] text-muted">{location}</p> : null}
        </Card>
      }
      connectionsContent={
        <Card>
          <p className="text-[15px] text-muted">
            View full social activity on{" "}
            <Link href={`/members/${activeHandle}`} className="font-semibold underline">
              member profile
            </Link>
            .
          </p>
        </Card>
      }
    />
  );
}
