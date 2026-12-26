// The phone's own contact picker. The member picks one card and only that card's number or email comes back; HorseGPT never reads the rest.
// Browsers without it (iPhone, laptops) have none, so the button hides and the member types the number instead.
type Card = { name?: string[]; tel?: string[]; email?: string[] };
type Picker = { select: (want: string[], opts: { multiple: boolean }) => Promise<Card[]> };

export const contactPicker = (): Picker | null =>
  typeof navigator !== "undefined" && "contacts" in navigator ? (navigator as Navigator & { contacts: Picker }).contacts : null;
