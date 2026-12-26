import type { MouseEvent } from "react";
import { Photo } from "@core/ui";
import type { Mark } from "../domain/id-photo";

/** A photo with its marks as numbered dots. onTap: where on the photo it was tapped, in percent. */
export function MarkedPhoto({ url, alt, marks, onTap }: { url: string; alt: string; marks: Mark[]; onTap?: (x: number, y: number) => void }) {
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onTap?.(((e.clientX - box.left) / box.width) * 100, ((e.clientY - box.top) / box.height) * 100);
  };
  return (
    <div className={`relative w-full overflow-hidden rounded-[12px] ${onTap ? "cursor-crosshair" : ""}`} onClick={onTap ? tap : undefined} data-testid="marked-photo">
      <Photo src={url} alt={alt} className="block h-auto w-full" />
      {marks.map((m, i) => (
        <span key={i} aria-hidden="true" style={{ left: `${m.x}%`, top: `${m.y}%` }}
          className="pointer-events-none absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-teal text-[14px] font-bold text-white [print-color-adjust:exact]">{i + 1}</span>
      ))}
    </div>
  );
}
