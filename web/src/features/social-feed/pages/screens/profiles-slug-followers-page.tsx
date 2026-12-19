import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { listPageFollowers } from "../profiles-data";
import { initials } from "../../domain/social-core";
import { Avatar, EmptyState, Icon } from "@core/ui";
import { LoadFailed } from "../../posts/states";
import { followerContacts } from "../../follow/contact-data";
import { OwnerContacts } from "../../follow/owner-contacts";

export const profilesSlugFollowersMetadata: Metadata = { title: "Followers" };

export async function ProfilesSlugFollowersScreen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id,name,slug,owner_id").eq("slug", slug).maybeSingle();
  if (!data) notFound();
  const page = data as { id: string; name: string; slug: string; owner_id: string | null };
  const me = await getMe();
  const mine = Boolean(me && page.owner_id === me.userId);
  const [list, contacts] = await Promise.all([listPageFollowers(page.id), mine ? followerContacts(page.id) : null]);
  return (
    <div className="mx-auto grid max-w-[680px] gap-1">
      <Link href={`/profiles/${page.slug}`} className="mb-1 inline-flex min-h-12 items-center gap-1 justify-self-start font-semibold"><Icon name="chevronLeft" size={18} />{page.name}</Link>
      <h1 className="mb-3">Who follows {page.name}</h1>
      {contacts && <div className="mb-6"><OwnerContacts slug={page.slug} list={contacts} /></div>}
      {list.state === "missing" ? (
        <EmptyState icon="user" title="Follower lists aren't switched on yet" body="Nothing to do now." />
      ) : list.state === "error" ? (
        <LoadFailed what="this list" href={`/profiles/${page.slug}/followers`} />
      ) : list.rows.length === 0 ? (
        <EmptyState icon="user" title="No followers yet" body={`Nobody you can see follows ${page.name} yet. Private follows aren't listed.`} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Followers">
          {list.rows.map((r) => {
            const inner = (
              <>
                <Avatar initials={initials(r.name ?? "?")} size={44} />
                <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]">
                  <span className="truncate font-semibold">{r.name ?? "Member"}</span>
                  <span className="text-[14.5px] text-muted">Member</span>
                </span>
                {r.handle && <Icon name="chevronRight" size={18} className="text-muted" />}
              </>
            );
            return (
              <li key={r.user_id}>
                {r.handle ? <Link href={`/members/${r.handle}`} className="flex min-h-[72px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">{inner}</Link>
                  : <div className="flex min-h-[72px] items-center gap-3 px-4 py-3">{inner}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
