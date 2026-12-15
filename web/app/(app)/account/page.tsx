import type { Metadata } from "next";
import Link from "next/link";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { AccountForm } from "@/components/account-form";
import { CopyButton } from "@/components/copy-button";

export const metadata: Metadata = { title: "Your profile" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const { data: acc } = await sb.from("accounts").select("first_name,last_name,city,residence_state,roles,photo_path").eq("user_id", me.userId).single();
  const photoUrl = acc?.photo_path ? (await sb.storage.from("photos").createSignedUrl(acc.photo_path, 3600)).data?.signedUrl ?? null : null;
  const { data: mine } = await sb.from("profiles").select("slug,name,kind").eq("owner_id", me.userId).order("name");
  const share = `/members/${me.memberNo}`;
  const isWelcome = welcome === "1" || !me.setupDone;

  return (
    <div className="grid gap-6">
      <h1>{isWelcome ? `Welcome, ${me.firstName}` : "Your profile"}</h1>
      {isWelcome && <p className="notice">Set up your profile so other members know who you are. You can change it any time.</p>}
      <AccountForm welcome={isWelcome} acc={{ userId: me.userId, first_name: acc?.first_name ?? me.firstName, last_name: acc?.last_name ?? me.lastName,
        city: acc?.city ?? null, residence_state: acc?.residence_state ?? null, roles: acc?.roles ?? [], photoUrl }} />

      <section className="panel p-4 grid gap-2" aria-labelledby="ids">
        <h2 id="ids">Your member number and share link</h2>
        <p>Member number: <span className="num font-semibold">#{me.memberNo}</span>. It never changes.</p>
        <p>Your profile link (members only): <Link href={share} className="num">{share}</Link></p>
        <CopyButton path={share} label="Copy my profile link" />
        <p className="text-sm text-muted">To bring someone new in, make a personal invite link on the <Link href="/invite">Invite page</Link>.</p>
      </section>

      <section className="grid gap-2" aria-labelledby="pages">
        <h2 id="pages">Your pages</h2>
        {(mine ?? []).length === 0 ? (
          <p className="text-muted">You haven’t made any pages. <Link href="/profiles/new">Make a page</Link> for your farm, business, riding, training or event.</p>
        ) : (
          <ul className="grid gap-1">{(mine ?? []).map((p) => <li key={p.slug}><Link href={`/profiles/${p.slug}`} className="inline-flex min-h-11 items-center">{p.name}</Link></li>)}</ul>
        )}
      </section>
    </div>
  );
}
