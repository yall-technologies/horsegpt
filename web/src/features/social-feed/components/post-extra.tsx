import Link from "next/link";
import { ClipPlayer } from "@/components/social/clip-player";
import type { FeedPost } from "@/lib/social-card";
import type { PostFile } from "@/lib/social-more";
import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { clock } from "../domain/attachment";
import { LiveBox } from "./live-box";
import { TwoRuns } from "./two-runs";

const SET_WORD = { series: "Series", podcast: "Podcast", folder: "Folder" } as const;
const LINE = "flex min-h-12 items-center gap-2 font-semibold";

function FileView({ file, post }: { file: PostFile; post: FeedPost }) {
  const name = file.name ?? "File", length = file.seconds ? ` · ${clock(file.seconds)}` : "";
  if (!file.url) return <p className="text-muted">{name} can&rsquo;t be opened right now.</p>;
  if (file.kind === "video") return <div className="grid gap-1 overflow-hidden rounded-[14px]"><ClipPlayer url={file.url} clip={post.more.clip} sound={post.more.sound_url} label={`Video from ${post.author_name}`} className="aspect-video" /></div>;
  if (file.kind === "sound") return <div className="grid gap-1 rounded-[14px] border border-line bg-side p-3"><p className="text-[15px] font-semibold">Voice note{length}</p><audio src={file.url} controls preload="metadata" className="w-full" aria-label={`Sound from ${post.author_name}`} /></div>;
  return <a href={file.url} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-side px-4 font-semibold text-ink no-underline"><Icon name="file" size={22} /><span className="long-text">{name}</span></a>;
}

function Pair({ post }: { post: FeedPost }) {
  const b = post.more.beside;
  if (!b) return null;
  if (!("id" in b) || !b.url) return <p className="text-[15px] text-muted">The other video isn&rsquo;t here any more.</p>;
  const mine = post.media.find((m) => m.kind === "video")?.url ?? (post.more.file?.kind === "video" ? post.more.file.url : null);
  return (
    <div className="grid gap-1">
      {mine ? <TwoRuns how={b.how} first={{ url: b.url, label: b.author_name, clip: b.clip, sound: b.sound_url }} second={{ url: mine, label: post.author_name, clip: post.more.clip, sound: post.more.sound_url }} /> : <ClipPlayer url={b.url} clip={b.clip} sound={b.sound_url} label={`Video from ${b.author_name}`} className="aspect-video" />}
      <Link href={`/feed/${b.id}`} className={LINE}>See {b.author_name}&rsquo;s post</Link>
    </div>
  );
}

/** A video already shown beside another isn't shown a second time. */
export const pairShown = (post: FeedPost) => { const b = post.more.beside; return Boolean(b && "id" in b && b.url && (post.media.length === 1 && post.media[0]?.kind === "video")); };

/** What a post carries besides words, photos and tags. */
export function PostExtra({ post, full }: { post: FeedPost; full?: boolean }) {
  const { more } = post, video = post.media.some((m) => m.kind === "video") || more.file?.kind === "video";
  return (
    <>
      {more.live && <LiveBox post={post} live={more.live} full={full} />}
      <Pair post={post} />
      {more.file && !(more.beside && more.file.kind === "video") && <FileView file={more.file} post={post} />}
      {more.sound_url && !video && <audio src={more.sound_url} controls preload="metadata" className="w-full" aria-label={`Sound on ${post.author_name}'s post`} />}
      {more.sound_of && <Link href={`/feed/sound/${more.sound_of.id}`} className={LINE}><Icon name="speaker" size={18} />Sound from {more.sound_of.author_name}</Link>}
      {more.listing && <Link href={`/market/${more.listing.id}`} className={buttonClass("secondary", "md", "justify-self-start")}>See the ad: {more.listing.title}</Link>}
      {more.sets?.map((s) => <Link key={s.id} href={`/feed/sets/${s.id}`} className={LINE}><Icon name={s.kind === "podcast" ? "mic" : "book"} size={18} />{SET_WORD[s.kind]}: {s.name}</Link>)}
      {more.note && (
        <aside aria-label="Added by members" className="grid gap-1 rounded-[14px] border border-gold-line bg-gold-soft p-3.5">
          <p className="font-semibold">Members added</p><p className="long-text">{more.note.body}</p>
          {more.note.source && <a href={more.note.source} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-12 items-center font-semibold">Where it comes from</a>}
        </aside>
      )}
    </>
  );
}
