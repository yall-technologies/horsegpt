import { Icon } from "@core/ui";
import { Photo } from "@core/ui/photo";
import type { Attachment } from "../domain/attachment";
import { LivePhoto } from "./live-photo";
import { MediaPlayer } from "./media-player";

// Photos, videos, video notes, stickers, files and voice messages inside a bubble. Links come from the server
// (short-lived, private buckets). In low-data mode a photo shows its small copy first, with "Load full photo".
export type PieceView = { lowData: boolean; livePhotos: boolean; speed: boolean };

function PhotoPiece({ f, links, view }: { f: Attachment; links: Map<string, string>; view: PieceView }) {
  const full = links.get(f.path);
  const alt = f.alt || f.name || "Photo";
  const small = f.preview ? links.get(f.preview) : undefined;
  const motion = f.live ? links.get(f.live) : undefined;
  if (!full) return <p className="text-[14px] text-muted">Photo not available</p>;
  if (view.lowData && small) {
    return (
      <span className="grid w-[280px] max-w-full gap-1">
        <Photo src={small} alt={alt} className="h-auto w-full rounded-[12px]" />
        <a href={full} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold">Load full photo</a>
      </span>
    );
  }
  if (view.livePhotos && motion) return <LivePhoto still={full} motion={motion} alt={alt} />;
  return (
    <span className="grid gap-1">
      <a href={full} target="_blank" rel="noreferrer"><Photo src={full} alt={alt} className="h-auto w-[280px] max-w-full rounded-[12px]" /></a>
      {f.quality === "hd" && <span className="text-[12.5px] font-semibold text-muted">HD</span>}
    </span>
  );
}

export function MessageAttachments({ files, links, transcript, view }: {
  files: Attachment[]; links: Map<string, string>; transcript: string | null; view: PieceView;
}) {
  if (files.length === 0) return null;
  return (
    <div className="grid gap-2">
      {files.map((f) => {
        if (f.kind === "photo") return <PhotoPiece key={f.path} f={f} links={links} view={view} />;
        const url = links.get(f.path);
        if (!url) return <p key={f.path} className="text-[14px] text-muted">{f.kind === "sticker" ? "Sticker no longer available" : "File not available"}</p>;
        if (f.kind === "sticker") return <Photo key={f.path} src={url} alt={f.name ?? "Sticker"} className="h-[120px] w-[120px] object-contain" />;
        if (f.kind === "voice" || f.kind === "video" || f.kind === "video_note") {
          const label = f.kind === "voice" ? "Voice message" : f.kind === "video_note" ? "Video note" : f.alt || f.name || "Video";
          return (
            <div key={f.path} className="grid gap-1">
              <MediaPlayer src={url} kind={f.kind} startMs={f.trim_start_ms} endMs={f.trim_end_ms} speed={view.speed} label={label} />
              {f.kind === "voice" && transcript && <p className="text-[15px] text-muted">&ldquo;{transcript}&rdquo;</p>}
            </div>
          );
        }
        return <a key={f.path} href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold"><Icon name="file" size={18} />{f.name ?? "File"}</a>;
      })}
    </div>
  );
}
