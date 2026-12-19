import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { memberNames } from "../../people/member-names";
import { ShareOut } from "../../posts/share-out";
import { recap } from "../challenge-data";

export const recapMetadata: Metadata = { title: "My season" };

// C36: my season on one card: posts, check-ins, reactions, challenges, badges and top friends.
export async function RecapScreen({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  if (!(await socialSwitch("social_recap"))) notFound();
  const sp = await searchParams;
  const now = new Date().getUTCFullYear();
  const year = Number.isInteger(Number(sp.year)) && Number(sp.year) <= now ? Number(sp.year) : now;
  const r = (await recap(year)).rows[0];
  const names = await memberNames(r?.top_friends ?? []);
  const tiles: [string, number][] = r ? [["Posts", r.posts], ["Check-ins", r.checkins], ["Reactions", r.reactions], ["Challenges done", r.challenges_done], ["Badges", r.badges]] : [];
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <PageHeader title={`My ${year} season`} sub="Only you see this until you share it." />
      {!r ? <p className="text-muted">Your season shows up here once you post, check in or join a challenge.</p> : (
        <section className="grid gap-4 rounded-[16px] border border-line bg-card p-5">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">{tiles.map(([l, n]) => <div key={l}><dt className="text-[14.5px] text-muted">{l}</dt><dd className="num text-[26px] font-semibold">{n}</dd></div>)}</dl>
          {r.top_friends.length > 0 && <p>Your biggest fans: {r.top_friends.map((f) => names.get(f)?.name ?? "a member").join(", ")}</p>}
          <ShareOut path={`/recap?year=${year}`} what="my season" />
        </section>
      )}
      <Link href={`/recap?year=${year - 1}`} className="inline-flex min-h-12 items-center font-semibold">See {year - 1}</Link>
    </div>
  );
}
