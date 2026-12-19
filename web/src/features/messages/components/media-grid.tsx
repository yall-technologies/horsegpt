import { timeAgo } from "@features/social-feed";
import { Icon } from "@core/ui";
import { Photo } from "@core/ui/photo";
import type { MediaTab } from "../domain/media";
import type { MediaRow } from "../services/list-media";
import type { Album } from "../services/list-albums";
import { AlbumPicker } from "./album-picker";
import { MediaPlayer } from "./media-player";

// One tab of a chat's media: photo and video tiles (with Add to album), or a list of files, voice messages or links.
export function MediaGrid({ threadId, tab, rows, links, albums, speed }: {
  threadId: string; tab: MediaTab; rows: MediaRow[]; links: Map<string, string>; albums: Album[]; speed: boolean;
}) {
  const now = new Date();
  const when = (r: MediaRow) => <span className="text-[13px] text-muted">{r.mine ? "You" : r.sender} · <time dateTime={r.at}>{timeAgo(r.at, now)}</time></span>;
  if (tab === "media") {
    return (
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {rows.map((r) => {
          const p = r.piece;
          const url = p ? links.get(p.path) : undefined;
          if (!p || !url) return null;
          const thumb = (p.preview && links.get(p.preview)) || url;
          return (
            <li key={`${r.messageId}-${p.path}`} className="grid content-start gap-1">
              <a href={url} target="_blank" rel="noreferrer" className="block">
                {p.kind === "photo" ? <Photo src={thumb} alt={p.alt || p.name || "Photo"} className="aspect-square w-full rounded-[12px] object-cover" />
                  : <span className="flex aspect-square w-full items-center justify-center rounded-[12px] border border-line bg-soft" aria-label={p.alt || "Video"}><Icon name="video" size={28} /></span>}
              </a>
              {when(r)}
              <AlbumPicker threadId={threadId} messageId={r.messageId} path={p.path} albums={albums} />
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <ul className="grid gap-2">
      {rows.map((r, i) => {
        const p = r.piece;
        const url = p ? links.get(p.path) : r.url;
        if (!url) return null;
        return (
          <li key={`${r.messageId}-${i}`} className="grid gap-1 rounded-[14px] border border-line bg-card p-3">
            {tab === "voice" && p
              ? <MediaPlayer src={url} kind="voice" startMs={p.trim_start_ms} endMs={p.trim_end_ms} speed={speed} label="Voice message" />
              : <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 break-all font-semibold">
                  <Icon name={tab === "links" ? "globe" : "file"} size={18} />{tab === "links" ? url : p?.name ?? "File"}
                </a>}
            {when(r)}
          </li>
        );
      })}
    </ul>
  );
}
