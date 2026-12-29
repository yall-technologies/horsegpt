// Times one chat answer from the moment the question reaches the server (saved with the answer's AI usage row).
export type AnsweredFrom = "ai" | "small_ai" | "saved_answer";
export type AnswerTimes = {
  totalMs: number; firstWordMs: number | null; firstSignMs: number | null; beforeAiMs: number | null;
  lookupMs: number; aiSteps: number; lookups: number;
};

export class AnswerClock {
  private readonly now: () => number;
  private readonly t0: number;
  private word: number | null = null;
  private sign: number | null = null;
  private asked: number | null = null;
  private lookupsMs = 0;
  private lookingSince = 0;
  private open = 0;
  private steps = 0;
  private lookups = 0;
  private emptyStep = false;

  constructor(now: () => number = Date.now) { this.now = now; this.t0 = now(); }

  get ms() { return this.now() - this.t0; }

  /** The first line went back to the member's screen. */
  sent() { this.sign ??= this.ms; }
  /** The AI is about to be asked. Only the first ask counts. */
  asking() { this.asked ??= this.ms; }
  /** An AI call starts. Words shown before it are cleared from the screen, so they don't count as the answer. */
  step() { this.steps += 1; this.emptyStep = true; this.word = null; this.closeLookups(); }
  /** Answer words went to the screen. */
  words() { this.emptyStep = false; this.word ??= this.ms; }
  /** The finished answer goes to the screen. One so short that none of it went before has its first word now. */
  finished() { this.word ??= this.ms; }
  /** A lookup is still running. */
  get looking() { return this.open > 0; }
  lookup() { this.emptyStep = false; this.lookups += 1; if (this.open === 0) this.lookingSince = this.now(); this.open += 1; }
  lookedUp() { if (this.open > 0 && --this.open === 0) this.lookupsMs += this.now() - this.lookingSince; }
  /** The answer ended. A last step with nothing in it only cleared the screen: no AI was called for it. */
  ended() { if (this.emptyStep && this.steps > 1) this.steps -= 1; this.emptyStep = false; this.closeLookups(); }
  /** An answer that wasn't streamed: how many AI calls and lookups it took. */
  whole(steps: number, lookups: number) { this.steps = steps; this.lookups = lookups; this.emptyStep = false; }

  private closeLookups() { if (this.open > 0) { this.open = 1; this.lookedUp(); } }

  times(): AnswerTimes {
    return { totalMs: this.ms, firstWordMs: this.word, firstSignMs: this.sign, beforeAiMs: this.asked, lookupMs: this.lookupsMs, aiSteps: this.steps, lookups: this.lookups };
  }
}
