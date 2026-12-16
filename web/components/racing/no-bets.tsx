import { Icon } from "@/components/ui/icons";

// Said plainly on every race screen. No links to betting sites, anywhere.
export function NoBets() {
  return (
    <p className="flex items-start gap-2 rounded-[12px] border border-line bg-side px-3 py-2.5 text-[15px]">
      <Icon name="shield" className="mt-0.5 shrink-0 text-teal" />
      <span><strong>HorseGPT doesn&rsquo;t take bets.</strong> Picks are for fun and points only. No money changes hands here.</span>
    </p>
  );
}
