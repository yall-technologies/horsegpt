/** down: no AI account could take the job. untouched: none is allowed or none could be reached, so nobody looked at it. */
export class NoModelAvailable extends Error {
  readonly down: boolean;
  readonly untouched: boolean;
  constructor(message: string, how: { down?: boolean; untouched?: boolean } = {}) {
    super(message);
    this.untouched = how.untouched ?? false;
    this.down = how.down ?? true;
  }
}

/** True when no AI was allowed or reachable, as opposed to one trying and failing. */
export const noAiNow = (e: unknown): boolean => e instanceof NoModelAvailable && e.untouched;
