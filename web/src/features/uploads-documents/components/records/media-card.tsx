import Image from "next/image";
import type { MediaItem } from "../../domain/extract-core";
import { ButtonLink } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { SectionCard } from "./section-card";

// The uploaded files, tagged with the horse, events, riders and breeder.
const TAG_LABEL: Record<string, string> = { horse: "Horse", event: "Events", rider: "Riders", breeder: "Breeder" };
export function MediaCard({ media, links = {}, addHref = "/chat?attach=1" }: { media: MediaItem[]; links?: Record<string, string>; addHref?: string }) {
  return (
    <SectionCard title="Files and media" id="media">
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {media.map((m) => {
          const url = m.path ? links[m.path] : undefined;
          return (
            <li key={m.id} className="overflow-hidden rounded-[14px] border border-line">
              <div className="grid aspect-[16/9] place-items-center bg-side text-muted">
                {url && m.kind === "photo"
                  ? <Image src={url} alt={m.title} width={400} height={225} unoptimized className="h-full w-full object-cover" />
                  : <Icon name={m.kind === "video" ? "video" : m.kind === "photo" ? "photo" : "doc"} size={36} />}
              </div>
              <div className="p-3">
                <p className="font-semibold">{url ? <a href={url} target="_blank" rel="noopener noreferrer">{m.title}</a> : m.title}</p>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-[14.5px]">
                  {m.tags.map((t) => (
                    <div key={t.kind + t.label} className="contents">
                      <dt className="text-muted">{TAG_LABEL[t.kind] ?? t.kind}</dt><dd className="long-text">{t.label}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </li>
          );
        })}
        <li className="grid grid-cols-1 content-center gap-2 rounded-[14px] border border-dashed border-line-strong p-4">
          <ButtonLink href={addHref} variant="secondary" icon="plus">Add a photo or run video</ButtonLink>
          <p className="text-[14.5px] text-muted">I&apos;ll tag the horse, rider and event from what I see and the date.</p>
        </li>
      </ul>
    </SectionCard>
  );
}

// Everything together, in the order of the approved horse page mockup.
