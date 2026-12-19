import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon, PageHeader } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { socialLimits } from "../../config/limits";
import { streams } from "../live-data";
import { parties } from "../plus-data";
import { PartyForm } from "../plus-forms";

export const liveTogetherMetadata: Metadata = { title: "Watch together" };

// Watch parties: a live stream with shared comments (W41).
export async function LiveTogetherScreen() {
  if (!(await socialSwitch("social_watch_party"))) notFound();
  const n = (await socialLimits()).social_feed_page_size;
  const [list, live, soon] = await Promise.all([parties(n), streams("live", n), streams("scheduled", n)]);
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/live" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Live</Link>
      <PageHeader title="Watch together" sub="Watch a live with friends and talk about it as it happens." />
      {list.rows.length === 0 ? <p className="text-muted">No watch parties right now.</p>
        : <ul className="grid gap-2">{list.rows.map((p) => <li key={p.id}><Link href={`/live/together/${p.id}`} className="flex min-h-12 items-center rounded-[16px] border border-line bg-card p-4 font-semibold no-underline">{p.title}</Link></li>)}</ul>}
      <PartyForm streams={[...live.rows, ...soon.rows].map((s) => ({ id: s.id, title: s.title }))} />
    </div>
  );
}
