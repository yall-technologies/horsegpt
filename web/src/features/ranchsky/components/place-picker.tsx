import Link from "next/link";
import { cx } from "@core/ui/cx";

const CHIP = "inline-flex min-h-11 items-center rounded-full border px-4 font-semibold no-underline long-text";
export type Choice = { href: string; label: string; on: boolean };

export function PlacePicker({ choices }: { choices: Choice[] }) {
  if (choices.length < 2) return null;
  return (
    <nav aria-label="Places">
      <ul className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <li key={c.href} className="max-w-full"><Link href={c.href} aria-current={c.on ? "page" : undefined} className={cx(CHIP, c.on ? "border-teal bg-teal text-white" : "border-line bg-card text-ink")}>{c.label}</Link></li>
        ))}
      </ul>
    </nav>
  );
}
