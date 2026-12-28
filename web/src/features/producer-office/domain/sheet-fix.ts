// What to send when the office fixes one result. A box left empty keeps what is there.
export type FixInput = {
  time: { seconds: number; text: string } | null; code: string | null; place: number | null;
  moneyCents: number | null; rider: string; sameRider: boolean; horse: string;
};

export function resultChanges(f: FixInput): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  if (f.time) Object.assign(out, { time_seconds: f.time.seconds, time_text: f.time.text, no_time_code: null });
  // A no-time code takes the time and the place away.
  if (f.code) Object.assign(out, { no_time_code: f.code, time_seconds: null, time_text: f.code, place: null });
  if (f.place !== null && !f.code) out.place = f.place;
  if (f.moneyCents !== null) out.money_cents = f.moneyCents;
  // Same person: the spelling is fixed across the show and what they were paid comes along. Someone else: the money is theirs.
  if (f.rider) Object.assign(out, { rider_name: f.rider, same_rider: f.sameRider });
  if (f.horse) out.horse_name = f.horse;
  return out;
}
