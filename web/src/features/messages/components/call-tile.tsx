"use client";
import { cx } from "@core/ui";

// One person on a call: their video (or their name on a plain tile for voice), the loudest first and larger.
export function CallTile({ stream, name, big, muted, video }: { stream: MediaStream | null; name: string; big: boolean; muted?: boolean; video: boolean }) {
  return (
    <figure className={cx("relative grid place-items-center overflow-hidden rounded-[18px] border border-line bg-side", big ? "min-h-[40vh] sm:col-span-2" : "min-h-[22vh]")}>
      {stream && video ? (
        <video ref={(n) => { if (n && n.srcObject !== stream) n.srcObject = stream; }} autoPlay playsInline muted={muted} className="h-full w-full object-cover" aria-label={name} />
      ) : (
        <>
          <span className="text-[22px] font-semibold">{name}</span>
          {stream && !muted && <audio ref={(n) => { if (n && n.srcObject !== stream) n.srcObject = stream; }} autoPlay aria-label={`${name} audio`} />}
        </>
      )}
      <figcaption className="absolute bottom-2 left-2 rounded-full border border-line bg-card px-3 py-1 text-[14px] font-semibold">{name}</figcaption>
    </figure>
  );
}
