// The AI library's own first-word limit starts only after the AI company has answered the call, so a company that
// takes the question and never answers kept the member waiting for the whole answer's limit. This one starts at once.
export function firstWordLimit(waitMs: number, stop: AbortSignal) {
  const late = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = () => { clearTimeout(timer); timer = setTimeout(() => late.abort(new Error(`no first word in ${waitMs} ms`)), waitMs); };
  const done = () => clearTimeout(timer);
  return {
    signal: AbortSignal.any([stop, late.signal]),
    wait,
    done,
    /** Call with each piece of the stream: the first real one ends the wait, and the next step starts a new one. */
    saw(part: { type: string }) {
      if (part.type === "finish-step") wait();
      else if (part.type !== "start" && part.type !== "start-step") done();
    },
  };
}
