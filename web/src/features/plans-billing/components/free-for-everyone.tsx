import { Icon } from "@/components/ui";
import { FREE_FOR_EVERYONE } from "../domain/plan-catalog";

// Everything in the app is free on every plan. Paid plans only raise AI use (Kinnon, Dec 16, 2026).
export function FreeForEveryone() {
  return (
    <section aria-labelledby="free-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="free-h" className="text-[19px]">Free on every plan</h2>
      <p className="long-text text-muted">Everything in HorseGPT is free. You pay only if you want more AI.</p>
      <ul className="grid gap-2.5 md:grid-cols-2">
        {FREE_FOR_EVERYONE.map((g) => (
          <li key={g.area} className="flex gap-2.5">
            <Icon name="check" size={18} className="mt-1 shrink-0 text-teal" />
            <span><span className="font-semibold">{g.area}:</span> {g.items}</span>
          </li>
        ))}
      </ul>
      <p className="text-[15px] text-muted">
        Featured marketplace ads are free for everyone for now.
      </p>
    </section>
  );
}
