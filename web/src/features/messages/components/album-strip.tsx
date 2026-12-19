import Link from "next/link";
import { Photo } from "@core/ui/photo";
import { albumAction } from "../actions/album-action";
import type { Album } from "../services/list-albums";

// The chat's albums (cover, name, how many) and "New album". Anyone in the chat makes one and adds to it.
export function AlbumStrip({ threadId, albums, covers }: { threadId: string; albums: Album[]; covers: Map<string, string> }) {
  return (
    <section className="grid gap-2" aria-label="Albums">
      <h2 className="text-[18px]">Albums</h2>
      {albums.length > 0 && (
        <ul className="flex gap-3 overflow-x-auto pb-1">
          {albums.map((a) => {
            const cover = a.cover ? covers.get(a.cover) : undefined;
            return (
              <li key={a.id} className="shrink-0">
                <Link href={`/messages/${threadId}/media/albums/${a.id}`} className="grid w-[120px] gap-1">
                  {cover ? <Photo src={cover} alt="" className="h-[120px] w-[120px] rounded-[12px] object-cover" />
                    : <span className="h-[120px] w-[120px] rounded-[12px] border border-line bg-soft" aria-hidden="true" />}
                  <span className="truncate font-semibold">{a.name}</span>
                  <span className="text-[13px] text-muted"><span className="num">{a.items}</span> {a.items === 1 ? "item" : "items"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <form action={albumAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="tool" value="create" /><input type="hidden" name="thread" value={threadId} />
        <label className="grid flex-1 gap-1 font-semibold">New album
          <input name="name" required maxLength={80} placeholder="Spring show, foal pictures…" className="input min-h-12 font-normal" />
        </label>
        <button type="submit" className="btn btn-secondary min-h-12">Make album</button>
      </form>
    </section>
  );
}
