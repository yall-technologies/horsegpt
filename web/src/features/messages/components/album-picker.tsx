import { albumAction } from "../actions/album-action";
import type { Album } from "../services/list-albums";

// "Add to album" under one photo or video in the media tab.
export function AlbumPicker({ threadId, messageId, path, albums }: { threadId: string; messageId: string; path: string; albums: Album[] }) {
  if (albums.length === 0) return null;
  return (
    <details className="text-[14px]">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Add to album</summary>
      <form action={albumAction} className="grid gap-1 pt-1">
        <input type="hidden" name="tool" value="add" /><input type="hidden" name="thread" value={threadId} />
        <input type="hidden" name="message" value={messageId} /><input type="hidden" name="path" value={path} />
        <label className="sr-only" htmlFor={`album-${path}`}>Album</label>
        <select id={`album-${path}`} name="album" className="input min-h-11">{albums.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <button type="submit" className="btn btn-secondary min-h-11">Add</button>
      </form>
    </details>
  );
}
