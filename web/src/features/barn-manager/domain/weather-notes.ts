type Sky = { temp: number | null; wind: number | null; rain: number | null; low: number | null };
type Lines = { heat: number; cold: number; wind: number; rain: number };

/** What the weather means for turnout, by the lines Admin set. The barn decides; this only points it out. */
export function weatherNotes(sky: Sky, line: Lines): string[] {
  const out: string[] = [];
  if (sky.temp !== null && sky.temp >= line.heat) out.push("It is hot. Think about shade, water and a shorter turnout.");
  if (sky.temp !== null && sky.temp <= line.cold) out.push("It is very cold. Think about blankets and keeping horses in.");
  if (sky.wind !== null && sky.wind >= line.wind) out.push("The wind is strong. Think about keeping horses in.");
  if (sky.rain !== null && sky.rain >= line.rain) out.push("Rain is likely tonight. It may be muddy.");
  if (sky.low !== null && sky.low <= line.cold && !(sky.temp !== null && sky.temp <= line.cold)) out.push("Tonight gets very cold. Check blankets and water before dark.");
  return out;
}
