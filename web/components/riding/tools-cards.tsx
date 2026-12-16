import Link from "next/link";
import { Icon, type IconName } from "@/components/ui";

// Riding tools on All areas: one card each.
const TOOLS: { href: string; title: string; body: string; icon: IconName }[] = [
  { href: "/goals", title: "Goals and streaks", body: "Ride 5 days a week, haul to 10 rodeos. Log in one tap, keep the streak, earn badges.", icon: "trophy" },
  { href: "/arena", title: "Arena and course designer", body: "Drag barrels, jumps, poles and cones. See distances and strides. Print it.", icon: "ruler" },
  { href: "/lesson-horses", title: "Lesson horse limits", body: "Daily and weekly limits per horse, and who can still work today.", icon: "gauge" },
  { href: "/weather", title: "Weather at the barn", body: "Now and the next 3 days, with heat and cold care tips. US barns.", icon: "sun" },
  { href: "/genetics", title: "Foal color calculator", body: "Odds of each foal color from the sire and dam, with the lethal white check.", icon: "dna" },
  { href: "/settings", title: "Units", body: "Pounds or kilograms, hands or centimetres, miles or kilometres, °F or °C.", icon: "settings" },
];

export function ToolsCards() {
  return (
    <section aria-labelledby="h-tools" className="mb-7">
      <h2 id="h-tools" className="mb-3">Riding tools</h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="flex h-full gap-3.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={t.icon} size={22} /></span>
              <span className="grid min-w-0 gap-0.5"><span className="font-bold underline decoration-1 underline-offset-[3px]">{t.title}</span><span className="text-[15px] text-muted">{t.body}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
