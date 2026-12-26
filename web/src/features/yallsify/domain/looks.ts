/** The top of a public website in each look, in our own colors only. */
const BARN = "border-teal bg-teal text-white";
const TOPS: Record<string, string> = {
  barn: BARN,
  hay: "border-gold-line bg-gold-soft text-ink",
  sky: "border-info-line bg-info-soft text-ink",
  ink: "border-ink bg-ink text-main",
};
export const topClass = (look: string): string => TOPS[look] ?? BARN;
