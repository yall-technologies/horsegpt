"use client";
import { useState } from "react";
import Image from "next/image";
import { Icon } from "@core/ui";
import { Dialog } from "@/components/riding/dialog";
import { ICON, PHOTO } from "../../config/ui";
import type { ChatFile } from "../../domain/types";
import { VoicePlayer } from "./voice-player";

/** Photos, videos, voice messages and papers in a message. A photo opens large when tapped. */
export function Files({ files }: { files: ChatFile[] }) {
  const [big, setBig] = useState<ChatFile | null>(null);
  const photos = files.filter((f) => f.kind === "photo");
  return (
    <>
      {photos.length ? (
        <div className={photos.length > 1 ? "grid grid-cols-2 gap-1.5" : "grid"}>
          {photos.map((f) => (f.url ? (
            <button key={f.path} type="button" onClick={() => setBig(f)} aria-label={f.alt ? `Open photo: ${f.alt}` : "Open photo"} className="overflow-hidden rounded-[12px]">
              <Image src={f.url} alt={f.alt ?? ""} width={PHOTO.small} height={PHOTO.small} unoptimized className="max-h-80 min-h-24 w-full object-cover" />
            </button>
          ) : <Gone key={f.path} what="photo" />))}
        </div>
      ) : null}
      {files.filter((f) => f.kind !== "photo").map((f) => {
        if (!f.url) return <Gone key={f.path} what="file" />;
        if (f.kind === "voice") return <VoicePlayer key={f.path} url={f.url} seconds={f.seconds ?? 0} />;
        if (f.kind === "video") return <video key={f.path} src={f.url} controls preload="metadata" playsInline aria-label={f.alt ?? "Video"} className="max-h-80 w-full rounded-[12px] bg-ink" />;
        return <a key={f.path} href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 font-semibold"><Icon name="file" size={ICON.big} /><span className="long-text">{f.name ?? "Open the file"}</span></a>;
      })}
      <Dialog open={Boolean(big)} onClose={() => setBig(null)} title={big?.alt || "Photo"} wide>
        {big?.url ? <Image src={big.url} alt={big.alt ?? "Photo from this chat"} width={PHOTO.large} height={PHOTO.large} unoptimized className="mx-auto h-auto max-h-[70dvh] w-auto max-w-full rounded-[12px]" /> : null}
      </Dialog>
    </>
  );
}
const Gone = ({ what }: { what: string }) => <p className="text-[15px] text-muted">This {what} couldn&rsquo;t open. Reload to try again.</p>;
