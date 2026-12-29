import Image from "next/image";
import { Icon } from "@core/ui/icons";
import type { RecordPhoto } from "../data/photos";

const THUMB = 80;

/** Small pictures of what's attached to a record. Each opens full size. */
export function RecordPhotos({ photos, name }: { photos: RecordPhoto[]; name: string }) {
  if (!photos.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-2" aria-label={`Photos and files for ${name}`}>
      {photos.map((p, i) => (
        <li key={p.path}>
          <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.pdf ? "file" : "photo"} ${i + 1} for ${name}`}
            className="grid h-20 w-20 place-items-center overflow-hidden rounded-[10px] border border-line bg-side text-muted no-underline">
            {p.pdf ? <span className="grid justify-items-center gap-1 text-[13px] font-semibold"><Icon name="file" />PDF</span> : <Image src={p.url} alt="" width={THUMB} height={THUMB} unoptimized className="h-20 w-20 object-cover" />}
          </a>
        </li>
      ))}
    </ul>
  );
}
