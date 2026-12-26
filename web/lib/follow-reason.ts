const place = (city: string | null, state: string | null) => [city, state].filter(Boolean).join(", ");

/** Why someone is offered: "Follows you · Followed by 3 people you follow · Ogden, UT". */
export function suggestionReason(s: { follows_you: boolean; shared: number; city: string | null; state: string | null }): string {
  const shared = Number(s.shared);
  return [
    s.follows_you ? "Follows you" : "",
    shared > 0 ? `Followed by ${shared === 1 ? "1 person" : `${shared} people`} you follow` : "",
    place(s.city, s.state),
  ].filter(Boolean).join(" · ");
}
