import type { Block } from "../../domain/site";

export const BlocksPart = ({ blocks }: { blocks: Block[] }) => blocks.map((b, i) => (
  <section key={i} className="grid gap-2">
    {b.title && <h2 className="text-[22px] long-text">{b.title}</h2>}
    <p className="whitespace-pre-wrap long-text">{b.body}</p>
  </section>
));
