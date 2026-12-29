import "server-only";
import { noAiNow } from "@core/ai";

/** Watches the AI calls made for one file, to tell "nobody was there to ask" from "somebody was asked and it didn't work". */
export class WhoWasAsked {
  private asked = false;
  private nobody = false;

  async watch<T>(call: Promise<T>): Promise<T> {
    try {
      const answer = await call;
      this.asked = true;
      return answer;
    } catch (e) {
      if (noAiNow(e)) this.nobody = true; else this.asked = true;
      throw e;
    }
  }

  /** True when every call found no AI allowed or reachable, so nobody looked at the file. */
  get noAi(): boolean { return this.nobody && !this.asked; }
}
