import Link from "next/link";
import { Card } from "@core/ui/card";
import { Icon } from "@core/ui/icons";
import { HOME_LINKS } from "../domain/home-links";

/** Every part of Horse Health, one tap away. */
export function HomeLinks({ hide }: { hide: string[] }) {
  return (
    <section aria-labelledby="h-tools" className="grid gap-3">
      <h2 id="h-tools">Health tools</h2>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {HOME_LINKS.filter((t) => !hide.includes(t.href)).map((t) => (
          <li key={t.href}>
            <Card className="grid h-full content-start gap-1">
              <h3 className="flex items-center gap-2 text-[18px]"><Icon name={t.icon} className="text-teal" />{t.title}</h3>
              <p className="text-muted">{t.body}</p><p className="mt-auto pt-2"><Link href={t.href} className="inline-flex min-h-12 items-center font-semibold">Open {t.open}</Link></p>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
