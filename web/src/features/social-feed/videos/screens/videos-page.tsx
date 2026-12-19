import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { Button, ButtonLink, PageHeader, Tabs } from "@core/ui";
import { isUuid } from "../../domain/social-core";
import { socialLimits } from "../../config/limits";
import { MINUTE_S } from "../../config/caps";
import { socialSwitch } from "../../config/switches";
import { LoadFailed } from "../../posts/states";
import { stats, tracks, video, videoFeed, type Video } from "../video-data";
import { VideoMaker } from "../video-maker";
import { VideoPlayer } from "../video-player";
import { OfflineButton } from "../offline-button";

export const videosMetadata: Metadata = { title: "Videos" };
export const videoIdMetadata: Metadata = { title: "Video" };
export const videosNewMetadata: Metadata = { title: "New video" };
const KINDS = { short: "short", long: "long" } as const;
const mins = (s: number) => `${Math.floor(s / MINUTE_S)}:${String(Math.round(s % MINUTE_S)).padStart(2, "0")}`;
const edit = (v: Video, label: string) => ({ ...v, sound: v.audio_tracks?.audio_url ?? null, label });

// C27: the Videos tab, ordered by watch time, finish rate, remixes and freshness (Admin weights).
export async function VideosScreen({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  if (!(await socialSwitch("social_videos_tab"))) return <div className="mx-auto max-w-[680px]"><PageHeader title="Videos" sub="The Videos tab is switched off right now." /></div>;
  const kind = KINDS[show as keyof typeof KINDS] ?? null;
  const list = await videoFeed(kind, (await socialLimits()).social_feed_page_size);
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Videos" action={<div className="flex gap-2"><ButtonLink href="/videos/offline" icon="bookmark">Saved for offline</ButtonLink><ButtonLink href="/videos/new" variant="primary" icon="video">New video</ButtonLink></div>} />
      <Tabs label="Which videos" current={kind ?? "all"} items={[{ key: "all", label: "All", href: "/videos" }, { key: "short", label: "Shorts", href: "/videos?show=short" }, { key: "long", label: "Longer", href: "/videos?show=long" }]} />
      {list.state === "error" ? <LoadFailed what="videos" href="/videos" /> : list.rows.length === 0 ? <p className="text-muted">No videos yet. Post the first run.</p> : (
        <ul className="grid gap-4">
          {list.rows.map((v) => (
            <li key={v.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
              {v.url && <video src={v.url} preload="metadata" muted playsInline className="max-h-[420px] w-full rounded-[12px] bg-ink" aria-label={v.title ?? "Video"} />}
              <Link href={`/videos/${v.id}`} className="font-semibold">{v.title ?? "Video"}</Link>
              <p className="text-[14.5px] text-muted">{v.owner_name ?? "Member"} · {mins(v.duration_seconds)}{v.remixes ? ` · ${v.remixes} remixes` : ""}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// One video; ?with=<id> plays a second one beside it to compare two runs.
export async function VideoIdScreen({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ with?: string }> }) {
  const [{ id }, { with: other }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const [v, me, remix, offline, b] = await Promise.all([video(id), getMe(), socialSwitch("social_remix"), socialSwitch("social_offline_videos"), other && isUuid(other) ? video(other) : Promise.resolve(null)]);
  if (!v) notFound();
  const mine = me?.userId === v.owner_id;
  const st = mine ? await stats(id) : null;
  return (
    <div className="mx-auto grid max-w-[960px] gap-4">
      <PageHeader title={v.title ?? "Video"} />
      <div className={b ? "grid gap-3 md:grid-cols-2" : "grid"}>
        <VideoPlayer member={me?.userId} v={edit(v, v.title ?? "Video")} />
        {b && <VideoPlayer member={me?.userId} v={edit(b, b.title ?? "Second video")} />}
      </div>
      {v.video_chapters.length > 0 && <ol className="grid gap-1" aria-label="Chapters">{[...v.video_chapters].sort((x, y) => x.at_seconds - y.at_seconds).map((c) => <li key={c.at_seconds}>{mins(c.at_seconds)} {c.title}</li>)}</ol>}
      {st && <p className="text-[14.5px] text-muted">{st.views} plays by {st.viewers} people · average {st.avg_watch}s watched · {Math.round(st.finish_rate * 100)}% finished · {st.remixes} remixes</p>}
      <div className="flex flex-wrap gap-2">
        {remix && <ButtonLink href={`/videos/new?remix=${v.id}`} icon="retry">Remix</ButtonLink>}
        {offline && me && <OfflineButton url={v.url} card={{ id: v.id, member: me.userId, title: v.title ?? "Video", savedAt: "", trim_start: v.trim_start, trim_end: v.trim_end, speed: v.speed, overlay_text: v.overlay_text, captions_vtt: v.captions_vtt }} />}
        <form action="/videos/compare" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="a" value={v.id} />
          <label className="grid gap-1 text-[14.5px]"><span className="font-semibold">Compare with (video address)</span><input name="b" className="input" placeholder="/videos/…" /></label>
          <Button type="submit">Compare</Button>
        </form>
      </div>
    </div>
  );
}

export async function VideosNewScreen({ searchParams }: { searchParams: Promise<{ remix?: string }> }) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const { remix } = await searchParams;
  const [lim, editor, sounds, canRemix] = await Promise.all([socialLimits(), socialSwitch("social_editor"), tracks(), socialSwitch("social_remix")]);
  const remixOf = canRemix && remix && isUuid(remix) ? remix : null;
  return (
    <div className="mx-auto grid max-w-[560px] gap-4">
      <PageHeader title={remixOf ? "Remix" : "New video"} sub="Trim, speed, text, captions and sound are kept with the video; the original file stays as it is." />
      <VideoMaker userId={me.userId} maxMb={lim.social_post_upload_mb} editor={editor} sounds={sounds} remixOf={remixOf} />
    </div>
  );
}
