import { EmptyState } from "@core/ui";
import type { MyHorse } from "@/lib/data/horses";
import { HorseCard, horseLine } from "@/components/horses/horse-card";
import { horsePage } from "@/lib/horse-ref";

export function FollowedList({ horses }: { horses: MyHorse[] }) {
  if (!horses.length) return <EmptyState icon="horse" title="You're not following any horses" body="Open another member's horse and tap Follow. It shows here." action={{ label: "Search horses", href: "/horses" }} />;
  return (
    <ul className="grid gap-2 md:grid-cols-2">
      {horses.map((h) => <HorseCard key={h.id} href={horsePage(h.id)} name={h.name} callName={h.barn_name} details={horseLine(h.breed, h.foal_year, [h.color, h.sex].filter(Boolean).join(" "))} />)}
    </ul>
  );
}
