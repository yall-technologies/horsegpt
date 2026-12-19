import { MEDIA_GRID } from "../config/caps";
import Image from "next/image";
import type { MediaItem } from "../feed/social-data";
import { Icon, cx } from "@core/ui";

// Photos and videos on a post. A file that can't be shown right now gets a plain placeholder.
export function PostMedia({ items, author }: { items: MediaItem[]; author: string }) {
  if (!items.length) return null;
  const one = items.length === 1;
  return (
    <ul className={cx("grid gap-1.5 overflow-hidden rounded-[14px]", one ? "grid-cols-1" : "grid-cols-2")}>
      {items.slice(0, MEDIA_GRID).map((m, i) => (
        <li key={m.path} className={cx("relative overflow-hidden bg-soft", one ? "aspect-[4/3]" : "aspect-square")}>
          {m.url && m.kind === "video" ? (
            <video src={m.url} controls preload="metadata" className="h-full w-full bg-ink object-contain" aria-label={`Video from ${author}`} />
          ) : m.url ? (
            <Image src={m.url} alt={`Photo ${i + 1} from ${author}`} fill sizes="(min-width: 768px) 640px, 100vw" className="object-cover" />
          ) : (
            <div className="grid h-full place-items-center p-3 text-center text-[14.5px] text-muted">
              <span className="grid justify-items-center gap-1"><Icon name={m.kind === "video" ? "video" : "photo"} size={26} />{m.kind === "video" ? "Video" : "Photo"} can&rsquo;t be shown right now</span>
            </div>
          )}
          {i === MEDIA_GRID - 1 && items.length > MEDIA_GRID && (
            <span className="absolute inset-0 grid place-items-center bg-ink/60 text-[20px] font-bold text-white">+{items.length - MEDIA_GRID} more</span>
          )}
        </li>
      ))}
    </ul>
  );
}
