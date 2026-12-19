import { Icon } from "@core/ui";
import { Photo } from "@core/ui/photo";
import type { Attachment } from "../domain/attachment";

// Photos, videos, files and voice messages inside a bubble. Links come from the server (short-lived, private bucket).

export function MessageAttachments({ files, links, transcript }: { files: Attachment[]; links: Map<string, string>; transcript: string | null }) {
  if (files.length === 0) return null;
  return (
    <div className="grid gap-2">
      {files.map((f) => {
        const url = links.get(f.path);
        if (!url) return <p key={f.path} className="text-[14px] text-muted">File not available</p>;
        if (f.kind === "photo") return <a key={f.path} href={url} target="_blank" rel="noreferrer"><Photo src={url} alt={f.name ?? "Photo"} className="h-auto w-[280px] max-w-full rounded-[12px]" /></a>;
        if (f.kind === "video") return <video key={f.path} src={url} controls preload="metadata" className="max-w-full rounded-[12px]" />;
        if (f.kind === "voice") {
          return (
            <div key={f.path} className="grid gap-1">
              <audio src={url} controls preload="none" className="max-w-full" aria-label="Voice message" />
              {transcript && <p className="text-[15px] text-muted">&ldquo;{transcript}&rdquo;</p>}
            </div>
          );
        }
        return <a key={f.path} href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold"><Icon name="file" size={18} />{f.name ?? "File"}</a>;
      })}
    </div>
  );
}
