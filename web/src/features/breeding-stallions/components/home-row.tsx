import Link from "next/link";
import { Icon, type IconName } from "@core/ui/icons";

/** One tappable line of the breeding home: what it is, a line under it, and where it goes. */
export function HomeRow({ href, title, sub, icon, strong = false }: { href: string; title: string; sub?: string; icon?: IconName; strong?: boolean }) {
  return (
    <Link href={href} className={`flex min-h-16 items-center gap-3 rounded-[14px] border px-4 py-3 text-ink no-underline ${strong ? "border-gold bg-gold-soft" : "border-line bg-card hover:bg-side"}`}>
      {icon && <Icon name={icon} className="shrink-0 text-teal" />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold long-text">{title}</span>
        {sub && <span className="block text-[15px] text-muted long-text num">{sub}</span>}
      </span>
      <Icon name="chevronRight" className="shrink-0 text-muted" />
    </Link>
  );
}
