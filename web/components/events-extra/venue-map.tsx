import { pinLabel } from "@/lib/event-media";
import type { Pin } from "@/lib/data/events-extra";

// The venue map picture with numbered pins, and the key under it. Pins sit at percent positions, so they fit any width.
export function VenueMap({ url, pins, alt }: { url: string | null; pins: Pin[]; alt: string }) {
  return (
    <div className="grid gap-3">
      {url ? (
        <div className="relative overflow-hidden rounded-[14px] border border-line bg-soft">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed storage link, sized by its box */}
          <img src={url} alt={alt} className="block h-auto w-full" />
          {pins.map((p, i) => (
            <span key={p.id} aria-hidden="true" style={{ left: `${p.x}%`, top: `${p.y}%` }}
              className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-teal text-[14px] font-bold text-white shadow-[var(--shadow-pop)]">
              {i + 1}
            </span>
          ))}
        </div>
      ) : (
        <p className="rounded-[12px] border border-line bg-side px-4 py-3 text-[15.5px]">No map picture yet.</p>
      )}
      {pins.length > 0 && (
        <ol aria-label="Map key" className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {pins.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2.5">
              <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal text-[13px] font-bold text-white">{i + 1}</span>
              <span><span className="font-semibold">{p.label}</span> <span className="text-muted">· {pinLabel(p.kind)}</span></span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
