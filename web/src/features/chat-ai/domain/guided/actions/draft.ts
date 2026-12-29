// One message being read into one action. Whatever a field uses is claimed; what is left is checked at the end.
import { fold, taken, numbersIn, datesIn, timesIn, type Span, type NumberFound, type DescribedHorse } from "../pieces/index.ts";
import type { Records } from "./types.ts";

/** A question for the member. `field` says what the reply fills. */
export class Asking extends Error {
  field: string;
  /** Replies the member can tap instead of typing. */
  taps: readonly string[];
  constructor(field: string, text: string, taps: readonly string[] = []) {
    super(text);
    this.field = field;
    this.taps = taps;
  }
}

/** A stretch a pattern matched. `part(n)` is a group, in the member's own spelling. */
export type Hit = Span & { text: string; low: string; part: (n: number) => (Span & { text: string; low: string }) | null };

export type DraftInput = {
  message: string;
  today: string;
  horses: readonly DescribedHorse[];
  records: Records;
  answers: Record<string, string>;
};

export class Draft {
  readonly message: string;
  readonly low: string;
  readonly today: string;
  readonly horses: readonly DescribedHorse[];
  readonly records: Records;
  readonly answers: Record<string, string>;
  used: Span[] = [];

  constructor(input: DraftInput) {
    this.message = input.message;
    this.low = fold(input.message);
    this.today = input.today;
    this.horses = input.horses;
    this.records = input.records;
    this.answers = input.answers;
  }

  ask(field: string, text: string, taps: readonly string[] = []): never {
    throw new Asking(field, text, taps);
  }

  /** The reply already given for a field, as its own small draft. */
  reply(field: string): Draft | null {
    const said = this.answers[field];
    if (said === undefined) return null;
    return new Draft({ message: said, today: this.today, horses: this.horses, records: this.records, answers: {} });
  }

  slice(span: Span): string {
    return this.message.slice(span.from, span.to);
  }

  /** Matches over the folded message that nothing has claimed. */
  find(pattern: RegExp): Hit[] {
    const flags = pattern.flags.replace(/[gd]/g, "");
    return [...this.low.matchAll(new RegExp(pattern.source, `${flags}gd`))].flatMap((m) => {
      const span = { from: m.index, to: m.index + m[0].length };
      if (!m[0] || taken(span, this.used)) return [];
      const part = (n: number) => {
        const at = m.indices?.[n];
        return at ? { from: at[0], to: at[1], text: this.message.slice(at[0], at[1]), low: this.low.slice(at[0], at[1]) } : null;
      };
      return [{ ...span, text: this.slice(span), low: m[0], part }];
    });
  }

  /** The first match, claimed. */
  claim(pattern: RegExp): Hit | null {
    const hit = this.find(pattern)[0] ?? null;
    if (hit) this.used.push({ from: hit.from, to: hit.to });
    return hit;
  }

  claimAll(pattern: RegExp): Hit[] {
    const hits = this.find(pattern);
    this.used.push(...hits.map(({ from, to }) => ({ from, to })));
    return hits;
  }

  take(...spans: Span[]): void {
    this.used.push(...spans.map(({ from, to }) => ({ from, to })));
  }

  /** Numbers that are not part of a day or a clock time, and not yet used. */
  numbers(): NumberFound[] {
    const when = [...datesIn(this.message, this.today, "past"), ...timesIn(this.message)];
    return numbersIn(this.message, when).filter((n) => !taken(n, this.used));
  }
}
