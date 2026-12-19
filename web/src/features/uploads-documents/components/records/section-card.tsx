import type { ReactNode } from "react";
import type { HorseRecordData } from "../../domain/extract-core";
import { cx } from "@core/ui/cx";
import { SourceTags } from "./source-tag";

// The card frame every horse page section sits in: title, where its facts came from, and an optional side link.
export function SectionCard({ title, sources, aside, children, className, id }: {
  title: string; sources?: HorseRecordData["sources"]; aside?: ReactNode; children: ReactNode; className?: string; id?: string;
}) {
  return (
    <section aria-labelledby={id ? `${id}-h` : undefined} className={cx("rounded-[16px] border border-line bg-card p-4 md:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 id={id ? `${id}-h` : undefined} className="text-[19px] md:text-[18px]">{title}</h2>
        {sources && <SourceTags sources={sources} />}
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
    </section>
  );
}
