import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { listPageFollowers } from "@/lib/data/profiles";
import { initials } from "@/lib/social-core";
import { Avatar, EmptyState, Icon } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "Followers" };

export default async function PageFollowers({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id,name,slug").eq("slug", slug).maybeSingle();
  if (!data) notFound();
  const page = data as { id: string; name: string; slug: string };
  const list = await listPageFollowers(page.id);
  return (
    <div className="mx-auto grid max-w-[680px] gap-1">
      <Link href={`/profiles/${page.slug}`} className="mb-1 inline-flex min-h-12 items-center gap-1 justify-self-start font-semibold"><Icon name="chevronLeft" size={18} />{page.name}</Link>
      <h1 className="mb-3">Who follows {page.name}</h1>
      {list.state === "missing" ? (
        <EmptyState icon="user" title="Follower lists aren't switched on yet" body="Nothing to do now." />
      ) : list.state === "error" ? (
        <LoadFailed what="this list" href={`/profiles/${page.slug}/followers`} />
      ) : list.rows.length === 0 ? (
        <EmptyState icon="user" title="No followers you can see yet" body="Private follows and young riders you aren't connected to aren't listed." />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Followers">
          {list.rows.map((r) => {
            const inner = (
              <>
                <Avatar initials={initials(r.name ?? "?")} size={44} />
                <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]">
                  <span className="truncate font-semibold">{r.name ?? "Member"}</span>
                  <span className="text-[14.5px] text-muted">Member{r.member_no ? ` #${r.member_no}` : ""}</span>
                </span>
                {r.member_no && <Icon name="chevronRight" size={18} className="text-muted" />}
              </>
            );
            return (
              <li key={r.user_id}>
                {r.member_no ? <Link href={`/members/${r.member_no}`} className="flex min-h-[72px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">{inner}</Link>
                  : <div className="flex min-h-[72px] items-center gap-3 px-4 py-3">{inner}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
