import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../../domain/social-core";
import { socialLimits } from "../../config/limits";
import { memberNames } from "../../people/member-names";
import { stream } from "../live-data";
import { party, partyComments } from "../plus-data";
import { SayForm } from "../plus-forms";

export const liveTogetherIdMetadata: Metadata = { title: "Watch party" };

// One watch party: what is being watched and the shared comments.
export async function LiveTogetherIdScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [p, me, lim] = await Promise.all([party(id), getMe(), socialLimits()]);
  const pt = p.rows[0];
  if (!pt) notFound();
  const [s, talk] = await Promise.all([pt.stream_id ? stream(pt.stream_id) : null, partyComments(id, lim.social_feed_page_size)]);
  const names = await memberNames(talk.rows.map((c) => c.author));
  const watch = s?.status === "ended" ? s.replay_url : s?.playback_url;
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/live/together" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Watch together</Link>
      <PageHeader title={pt.title} sub={s ? s.title : "A video"} />
      {watch ? <Link href={watch} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold">Open the stream</Link>
        : s && <Link href={`/live/${s.id}`} className="inline-flex min-h-12 items-center font-semibold">Open the live</Link>}
      <section className="grid gap-2" aria-label="Comments">
        {talk.rows.length === 0 ? <p className="text-muted">No comments yet. Say hi.</p>
          : <ul className="grid gap-1">{talk.rows.map((c) => <li key={c.id}><span className="font-semibold">{names.get(c.author)?.name ?? "Member"}</span>: <span className="long-text">{c.body}</span></li>)}</ul>}
        {me && <SayForm party={id} />}
      </section>
    </div>
  );
}
