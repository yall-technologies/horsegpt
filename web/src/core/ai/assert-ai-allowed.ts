import "server-only";
import { getSwitches } from "@core/switches/get-switches";
import { monthlyCap } from "./month-cost";

export class AiBlocked extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.status = status;
  }
}

/** Global AI gate: Stop AI and the monthly cap apply to chat, vision, Coggins reads and ad writer. */
export async function assertAiAllowed(): Promise<void> {
  if ((await getSwitches()).stopAi) throw new AiBlocked("AI is paused.");
  if ((await monthlyCap()).paused) throw new AiBlocked("AI is paused until the monthly cap resets.");
}
