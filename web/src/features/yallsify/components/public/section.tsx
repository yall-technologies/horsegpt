import type { ReactNode } from "react";

export const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section aria-labelledby={id} className="grid grid-cols-[minmax(0,1fr)] gap-3"><h2 id={id} className="text-[22px]">{title}</h2>{children}</section>
);
