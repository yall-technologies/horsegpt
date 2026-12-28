export type SeasonChoice = { year: number; open: boolean; words: string };

/** The season a request starts on: the one asked for when it is open, else the first open one, else that year. */
export function firstSeason(choices: SeasonChoice[], wanted: number): number {
  const closed = (year: number) => choices.some((c) => c.year === year && !c.open);
  return closed(wanted) ? choices.find((c) => c.open)?.year ?? wanted : wanted;
}
