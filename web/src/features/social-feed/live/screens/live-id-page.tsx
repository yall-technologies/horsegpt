import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Button, ButtonLink, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../../domain/social-core";
import { stream } from "../live-data";
import { streamStatusAction } from "../live-actions";
import { LivePlusPanel } from "../plus-panel";

export const liveIdMetadata: Metadata = { title: "Live stream" };

// One stream: watch link for everyone who can see it; Start and End for the host.
export async function LiveIdScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [s, me] = await Promise.all([stream(id), getMe()]);
  if (!s) notFound();
  const mine = me?.userId === s.owner_id;
  const label = s.status === "live" ? "Live now" : s.status === "ended" ? "Ended" : `Starts ${new Date(s.starts_at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title={s.title} sub={label} />
      {s.about && <p className="long-text">{s.about}</p>}
      {s.playback_url && s.status !== "ended"
        ? <ButtonLink href={s.playback_url} variant="primary" icon="play" target="_blank" rel="noopener noreferrer" className="justify-self-start">Watch on its site</ButtonLink>
        : s.status !== "ended" && <p className="text-muted">The host hasn&rsquo;t added a watch link yet.</p>}
      {mine && s.status !== "ended" && (
        <form action={streamStatusAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={s.id} />
          {s.status === "scheduled" && <Button type="submit" name="status" value="live" variant="primary">Start now</Button>}
          <Button type="submit" name="status" value="ended" variant="danger">End stream</Button>
        </form>
      )}
      <LivePlusPanel stream={s.id} me={me?.userId ?? null} status={s.status} replay={s.replay_url ?? null} />
      <ButtonLink href="/live" icon="newsfeed" className="justify-self-start">All live and podcasts</ButtonLink>
    </div>
  );
}
