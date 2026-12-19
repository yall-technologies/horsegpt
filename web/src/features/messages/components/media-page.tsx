import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon, cx } from "@core/ui";
import { TabLink } from "@core/ui/tab-link";
import { LoadFailed } from "@/components/social/states";
import { isUuid } from "../domain/is-uuid";
import { MEDIA_TABS, isMediaTab } from "../domain/media";
import type { Attachment } from "../domain/attachment";
import { listMedia } from "../services/list-media";
import { listAlbums } from "../services/list-albums";
import { mediaSwitches } from "../services/media-switches";
import { pieceLinks } from "../services/piece-links";
import { AlbumStrip } from "./album-strip";
import { MediaGrid } from "./media-grid";

export const mediaMetadata: Metadata = { title: "Photos, files and links" };
type Search = Promise<{ tab?: string; q?: string; before?: string }>;

// /messages/[id]/media: chat info's media tab (BarnLine M22): photos and videos with albums (M23), files, voice and
// links, newest first, with photo search over descriptions, file names and message text.
export async function MediaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const back = <Link href={`/messages/${isUuid(id) ? id : ""}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the conversation</Link>;
  const on = await mediaSwitches();
  if (!isUuid(id) || !on.mediaTab) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="image" title="Media isn't available" body="Open the conversation to see its photos and files." /></div>;
  const tab = isMediaTab(sp.tab) ? sp.tab : "media";
  const q = on.photoSearch ? (sp.q ?? "").trim().slice(0, 100) || null : null;
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const [rows, albums] = await Promise.all([listMedia(id, tab, q, before), on.albums && tab === "media" ? listAlbums(id) : Promise.resolve([])]);
  const pieces = (rows ?? []).flatMap((r) => (r.piece ? [r.piece] : []));
  const covers: Attachment[] = albums.flatMap((a) => (a.cover ? [{ kind: "photo" as const, path: a.cover }] : []));
  const links = await pieceLinks([...pieces, ...covers]);
  const last = rows?.at(-1);
  const href = (t: string, extra = "") => `/messages/${id}/media?tab=${t}${q ? `&q=${encodeURIComponent(q)}` : ""}${extra}`;
  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      {back}
      <h1 className="text-[24px]">Photos, files and links</h1>
      <nav aria-label="Media kinds" className="flex flex-wrap gap-2">
        {MEDIA_TABS.map((t) => (
          <TabLink key={t.key} href={href(t.key)} aria-current={t.key === tab ? "page" : undefined}
            className={cx("inline-flex min-h-11 items-center rounded-full border border-line px-4 font-semibold", t.key === tab && "bg-teal text-white")}>{t.label}</TabLink>
        ))}
      </nav>
      {on.photoSearch && (
        <form action={`/messages/${id}/media`} className="flex gap-2" role="search">
          <input type="hidden" name="tab" value={tab} />
          <label htmlFor="media-q" className="sr-only">Search photos, files and links</label>
          <input id="media-q" name="q" defaultValue={q ?? ""} maxLength={100} placeholder="Search descriptions, file names, words" className="input min-h-12 flex-1" />
          <button type="submit" className="btn btn-secondary min-h-12"><Icon name="search" size={18} />Search</button>
        </form>
      )}
      {on.albums && tab === "media" && !q && <AlbumStrip threadId={id} albums={albums} covers={links} />}
      {rows === null ? <LoadFailed what="this chat's media" href={href(tab)} />
        : rows.length === 0 ? <EmptyState icon="image" title={q ? "Nothing found" : "Nothing here yet"} body={q ? "Try other words." : "Photos, files, voice messages and links sent in this chat show here."} />
        : <MediaGrid threadId={id} tab={tab} rows={rows} links={links} albums={albums} speed={on.speed} />}
      {last && rows && rows.length > 0 && (
        <Link href={href(tab, `&before=${encodeURIComponent(last.at)}`)} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Show older</Link>
      )}
    </div>
  );
}
