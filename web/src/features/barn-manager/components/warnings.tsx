import { Icon } from "@core/ui";

/** Things somebody should look at first. Nothing shows when there is nothing. */
export function Warnings({ title, list }: { title: string; list: readonly string[] }) {
  if (!list.length) return null;
  return (
    <section aria-label={title} className="grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4">
      <h2 className="flex items-center gap-2 text-[18px]"><Icon name="alert" />{title}</h2>
      <ul className="grid gap-1">{list.map((t) => <li key={t} className="long-text">{t}</li>)}</ul>
    </section>
  );
}
