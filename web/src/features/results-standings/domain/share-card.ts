// W48 (RS-47, R31): the words on a share card for one placing: horse and rider, event and class, time or score,
// place, and the Draft or Official label (RS-08). Pure; the picture is drawn from these lines.
export type CardInput = { horse: string | null; rider: string | null; event: string | null; className: string | null; date: string | null;
  place: number | null; timeText: string | null; score: number | null; status: string };
export type CardWords = { title: string; sub: string; figure: string; place: string | null; label: string };

const ORDINAL = ["th", "st", "nd", "rd"];
const TEEN_MIN = 11, TEEN_MAX = 13, TENS = 10, HUNDREDS = 100, LAST_SPECIAL = 3;
export function ordinal(n: number): string {
  const h = n % HUNDREDS, t = n % TENS;
  return `${n}${h >= TEEN_MIN && h <= TEEN_MAX ? "th" : ORDINAL[t <= LAST_SPECIAL ? t : 0]}`;
}

export function cardWords(c: CardInput): CardWords {
  const title = [c.horse, c.rider].filter(Boolean).join(" · ") || "A run";
  const sub = [c.event, c.className].filter(Boolean).join(" · ") || "Event not named";
  const figure = c.timeText ?? (c.score != null ? `${c.score} pts` : "");
  return { title, sub, figure, place: c.place != null ? ordinal(c.place) : null, label: c.status === "official" ? "Official" : c.status === "corrected" ? "Corrected" : "Draft" };
}
