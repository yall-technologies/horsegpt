import Link from "next/link";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import type { Need } from "../domain/needs-you";

/** What needs you now. Each one says what it is and opens the place to act. */
export function NeedsList({ needs }: { needs: Need[] }) {
  if (!needs.length) return null;
  return (
    <section aria-labelledby="h-needs" className="grid gap-3">
      <h2 id="h-needs">Needs you</h2>
      <ul className="grid gap-2">
        {needs.map((n) => (
          <li key={n.key} className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border p-4", n.urgent ? "border-error-line bg-error-soft" : "border-line bg-card")}>
            <Icon name={n.icon} className={n.urgent ? "text-error" : "text-teal"} />
            <div className="min-w-0 flex-1 basis-60"><p className="font-semibold long-text">{n.title}</p><p className="text-[15.5px] long-text">{n.words}</p></div>
            <Link href={n.href} className="inline-flex min-h-12 items-center font-semibold" aria-label={`${n.go}: ${n.title}`}>{n.go}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
