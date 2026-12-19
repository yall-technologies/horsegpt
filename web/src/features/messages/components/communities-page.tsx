import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@core/ui";
import { communitiesMine } from "../services/communities-mine";
import { pagesIOwn } from "../services/pages-i-own";
import { communityAction } from "../actions/community-action";

export const communitiesMetadata: Metadata = { title: "Communities" };

// /messages/c (BarnLine M25): communities I started or have a group in, and Start a community (optionally with one
// of my pages as its announcements).
export async function CommunitiesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [sp, list, pages] = await Promise.all([searchParams, communitiesMine(), pagesIOwn()]);
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div><Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Messages</Link></div>
      <h1 className="text-[24px]">Communities</h1>
      {list === null ? <p role="alert">Communities couldn&rsquo;t load. Pull to refresh.</p>
        : list.length === 0 ? <p className="text-muted">No communities yet. A club or show circuit can gather its groups here.</p> : (
          <ul className="grid gap-2">{list.map((c) => (
            <li key={c.id}><Link href={`/messages/c/${c.id}`} className="flex min-h-12 items-center justify-between rounded-[14px] border border-line bg-card px-4">
              <span className="font-semibold">{c.name}</span><span className="text-[14px] text-muted"><span className="num">{c.groups}</span> {c.groups === 1 ? "group" : "groups"}</span></Link></li>
          ))}</ul>
        )}
      {sp.error && <p role="alert">That community couldn&rsquo;t be started. Try again.</p>}
      <form action={communityAction} className="grid gap-2 rounded-[14px] border border-line bg-card p-3">
        <h2 className="text-[18px]">Start a community</h2>
        <label className="grid gap-1 font-semibold">Name<input name="name" required minLength={2} maxLength={80} className="input font-normal" placeholder="Summer show circuit" /></label>
        <label className="grid gap-1 font-semibold">About (optional)<textarea name="about" rows={2} maxLength={1000} className="input font-normal" /></label>
        {pages.length > 0 && (
          <label className="grid gap-1 font-semibold">Announcements from (optional)
            <select name="page" className="input font-normal" defaultValue=""><option value="">No page</option>{pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        )}
        <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Start community</button>
      </form>
    </div>
  );
}
