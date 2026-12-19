// Types for the chat-style profile setup.

export type RoleKey = "rider" | "trainer" | "owner" | "breeder" | "producer" | "farm" | "business" | "fan";

export type Answer = string | string[];
export type Answers = Record<string, Answer>;
export type Ctx = {
  firstName: string; lastName: string; town: string | null; state: string | null; roles: RoleKey[];
  answers: Answers; skipped: string[];
};

export type Question = {
  id: string;
  section: SectionKey;
  ask: (c: Ctx) => string;
  hint?: (c: Ctx) => string | null;
  chips?: (c: Ctx) => string[];
  multi?: boolean;
  typed?: boolean;               // the main answer is typed (chips are shortcuts)
  placeholder?: string;
  followUp?: boolean;            // part of the question before it: not counted toward the 8
  asks: (c: Ctx) => boolean;     // should this question be asked at all
  laterLabel: (c: Ctx) => string; // its row in "Add later" when skipped or over the cap
  prefill?: (c: Ctx) => string[];
};

export type SectionKey = "you" | "riding" | "farm" | "horses" | "breeding" | "training" | "events" | "business" | "fan";
