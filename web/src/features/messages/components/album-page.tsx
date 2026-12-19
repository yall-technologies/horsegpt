import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { Photo } from "@core/ui/photo";
import { LoadFailed } from "@/components/social/states";
import { isUuid } from "../domain/is-uuid";
import { albumItems } from "../services/album-items";
import { listAlbums } from "../services/list-albums";
import { pieceLinks } from "../services/piece-links";
import { albumAction } from "../actions/album-action";

export const albumMetadata: Metadata = { title: "Album" };

// /messages/[id]/media/albums/[album]: one album's photos and videos. Whoever added one, or made the album, can take
// it out (the photo stays in the chat).
export async function AlbumPage({ params }: { params: Promise<{ id: string; album: string }> }) {
  const { id, album } = await params;
  const back = <Link href={`/messages/${isUuid(id) ? id : ""}/media`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Photos, files and links</Link>;
  if (!isUuid(id) || !isUuid(album)) return <div className="mx-auto max-w-[900px]">{back}</div>;
  const [items, albums] = await Promise.all([albumItems(album), listAlbums(id)]);
  const meta = albums.find((a) => a.id === album);
  const links = await pieceLinks((items ?? []).flatMap((i) => (i.piece ? [i.piece] : [])));
  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      {back}
      <h1 className="text-[24px]">{meta?.name ?? "Album"}</h1>
      {items === null ? <LoadFailed what="this album" href={`/messages/${id}/media/albums/${album}`} />
        : items.length === 0 ? <EmptyState icon="image" title="No photos yet" body="Open Photos, files and links and tap Add to album under a photo." />
        : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {items.map((i) => {
              const url = links.get(i.path);
              const p = i.piece;
              return (
                <li key={i.path} className="grid content-start gap-1">
                  {url && p && (p.kind === "photo"
                    ? <a href={url} target="_blank" rel="noreferrer"><Photo src={(p.preview && links.get(p.preview)) || url} alt={p.alt || "Photo"} className="aspect-square w-full rounded-[12px] object-cover" /></a>
                    : <video src={url} controls preload="metadata" className="aspect-square w-full rounded-[12px] object-cover" aria-label={p.alt || "Video"} />)}
                  {(i.mine || meta?.mine) && (
                    <form action={albumAction}>
                      <input type="hidden" name="tool" value="remove" /><input type="hidden" name="thread" value={id} />
                      <input type="hidden" name="album" value={album} /><input type="hidden" name="path" value={i.path} />
                      <button type="submit" className="btn btn-ghost min-h-11 text-[14px]">Take out of album</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
