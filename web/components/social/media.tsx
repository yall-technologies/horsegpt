import Image from "next/image";
import Link from "next/link";
import type { MediaItem } from "@/lib/social-card";
import type { Clip } from "@/lib/social-more";
import { Icon, cx } from "@core/ui";
import { ClipPlayer } from "./clip-player";
import { LikeOnTap } from "./like-on-tap";

const SHOWN = 4;

// Photos and videos on a post, with the words the poster wrote for people who can't see them. A list shows the first
// four and links to the rest; the post's own page shows them all. A file that can't be shown gets a plain placeholder.
export function PostMedia({ items, author, alts = [], captions = [], all, href, clip, sound, likes }: { items: MediaItem[]; author: string; alts?: string[]; captions?: string[]; all?: boolean; href?: string; clip?: Clip; sound?: string | null; likes?: string }) {
  if (!items.length) return null;
  const one = items.length === 1;
  const first = items.findIndex((m) => m.kind === "video"); // how a video plays was set for the first one
  const more = all ? 0 : items.length - SHOWN;
  return (
    <ul className={cx("grid gap-1.5 overflow-hidden rounded-[14px]", one ? "grid-cols-1" : "grid-cols-2")}>
      {(all ? items : items.slice(0, SHOWN)).map((m, i) => (
        <li key={m.path} className={cx("relative overflow-hidden bg-soft", clip?.chapters?.length && i === first ? "col-span-full" : one ? "aspect-[4/3]" : "aspect-square")}>
          {m.url && i === first && (clip || sound) ? (
            <ClipPlayer url={m.url} clip={clip} sound={sound} label={alts[i] || `Video from ${author}`} className={clip?.chapters?.length ? "aspect-video" : "h-full"} />
          ) : m.url && m.kind === "video" ? (
            <video src={m.url} controls preload="metadata" className="h-full w-full bg-ink object-contain" aria-label={alts[i] || `Video from ${author}`} />
          ) : m.url ? (
            <LikeOnTap post={likes}><Image src={m.url} alt={alts[i] || `Photo ${i + 1} from ${author}`} fill sizes="(min-width: 768px) 640px, 100vw" className="object-cover" /></LikeOnTap>
          ) : (
            <div className="grid h-full place-items-center p-3 text-center text-[14.5px] text-muted">
              <span className="grid justify-items-center gap-1"><Icon name={m.kind === "video" ? "video" : "photo"} size={26} />{m.kind === "video" ? "Video" : "Photo"} can&rsquo;t be shown right now</span>
            </div>
          )}
          {captions[i] && m.kind === "photo" && <p className="absolute inset-x-0 bottom-0 bg-ink/75 px-3 py-2 text-[14.5px] leading-5 text-white">{captions[i]}</p>}
          {i === SHOWN - 1 && more > 0 && (href
            ? <Link href={href} className="absolute inset-0 grid place-items-center bg-ink/60 text-[20px] font-bold text-white no-underline hover:text-white">+{more} more</Link>
            : <span className="absolute inset-0 grid place-items-center bg-ink/60 text-[20px] font-bold text-white">+{more} more</span>)}
        </li>
      ))}
    </ul>
  );
}
