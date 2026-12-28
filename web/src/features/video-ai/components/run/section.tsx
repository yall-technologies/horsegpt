import type { ReactNode } from "react";

export const SECTIONS = [["scorecard", "Scorecard"], ["files", "Files"], ["details", "Details"], ["sharing", "Sharing"]] as const;

/** Jump links to the parts of the run page. The video stays where it is. */
export function SectionLinks() {
  return (
    <nav aria-label="Parts of this run" className="mt-6 border-b border-line">
      <ul className="flex flex-wrap gap-1">
        {SECTIONS.map(([k, name]) => <li key={k}><a href={`#${k}`} className="inline-flex min-h-11 items-center px-3 font-semibold">{name}</a></li>)}
      </ul>
    </nav>
  );
}

export function Section({ id, title, children }: { id: (typeof SECTIONS)[number][0]; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-8 grid max-w-[860px] scroll-mt-20 gap-4">
      <h2 id={`${id}-title`} className="text-[21px]">{title}</h2>
      {children}
    </section>
  );
}
