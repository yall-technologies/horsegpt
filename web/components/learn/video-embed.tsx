import { embedUrl, providerLabel, validVideoKey, watchUrl } from "@/lib/learn-core";

// A YouTube or Vimeo video in a privacy-friendly player (no tracking cookies), or an uploaded file.
export function VideoEmbed({ provider, videoKey, fileUrl, title }:
  { provider: string; videoKey: string | null; fileUrl?: string | null; title: string }) {
  if ((provider === "youtube" || provider === "vimeo") && videoKey && validVideoKey(provider, videoKey)) {
    const v = { provider, key: videoKey } as const;
    return (
      <figure className="grid gap-2">
        <div className="relative aspect-video overflow-hidden rounded-[16px] border border-line bg-ink">
          <iframe src={embedUrl(v)} title={title} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
            allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            className="absolute inset-0 h-full w-full border-0" />
        </div>
        <figcaption className="text-[14.5px] text-muted">
          Plays from {providerLabel(provider)}. <a href={watchUrl(v)} target="_blank" rel="noopener noreferrer">Open on {providerLabel(provider)}</a>
        </figcaption>
      </figure>
    );
  }
  if (provider === "file" && fileUrl) {
    return (
      <div className="overflow-hidden rounded-[16px] border border-line bg-ink">
        <video src={fileUrl} controls preload="metadata" playsInline className="aspect-video w-full" aria-label={title} />
      </div>
    );
  }
  return (
    <div className="grid aspect-video place-items-center rounded-[16px] border border-line bg-soft p-4 text-center text-muted">
      This video can&rsquo;t be shown right now.
    </div>
  );
}
