import type { ModelMessage } from "ai";

const NOT_WRITING = new Set(["reasoning-delta", "tool-input-start", "tool-call"]);
type Step = { response: { messages: readonly ModelMessage[] } };

/** Stops a round that is still thinking or looking when time runs short, so the answer can be written from what came back.
 *  A round that is already writing is left alone. */
export function thinksInTime(member: AbortSignal, msLeft: number) {
  const late = new AbortController();
  const said: ModelMessage[] = [];
  let writing = false, due = false;
  const stopUnlessWriting = () => { if (due && !writing) late.abort(new Error("still thinking")); };
  const timer = setTimeout(() => { due = true; stopUnlessWriting(); }, Math.max(1, msLeft));
  return {
    /** What the round needs: when to stop, and where to say how it goes. */
    watch: {
      abortSignal: AbortSignal.any([member, late.signal]),
      onChunk: ({ chunk }: { chunk: { type: string } }) => {
        if (chunk.type === "text-delta") writing = true;
        else if (NOT_WRITING.has(chunk.type)) { writing = false; stopUnlessWriting(); }
      },
      onStepEnd: (step: Step) => { said.push(...step.response.messages); },
    },
    /** What the finished steps said and found, also when the round was stopped. */
    said,
    done: () => clearTimeout(timer),
  };
}
