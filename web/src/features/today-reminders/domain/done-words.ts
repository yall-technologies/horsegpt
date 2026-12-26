// What a tap on Done says back, from the database's own answer.
export type DoneAnswer = {
  occurs_at?: string; record_id?: string | null; record_ids?: string[]; next_event_id?: string | null; next_on?: string | null; rest_event_id?: string | null; duplicate?: boolean;
};

export function doneWords(a: DoneAnswer, day: (ymd: string) => string): string {
  if (a.duplicate) return "Already marked done.";
  const n = a.record_ids?.length ?? 0;
  const logged = n > 1 ? ` Logged for ${n} horses.` : n === 1 ? " Logged on the horse's record." : "";
  const next = a.next_event_id && a.next_on ? ` Next one is due ${day(a.next_on)}.` : "";
  const rest = a.rest_event_id ? " The other horses are still due." : "";
  return `Done.${logged}${next}${rest}`;
}
