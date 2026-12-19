"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <ul className="flex gap-1">
      {links.map((l) => {
        const active = path === l.href || path.startsWith(l.href + "/");
        return (
          <li key={l.href}>
            <Link href={l.href} aria-current={active ? "page" : undefined}
              className={`inline-flex items-center min-h-11 px-3 font-semibold no-underline border-b-4 ${
                active ? "border-gold text-ink" : "border-transparent text-muted hover:text-ink"}`}>
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
