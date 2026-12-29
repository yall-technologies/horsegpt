const NOT_YET: ReadonlySet<string> = new Set(["start", "start-step", "finish-step", "finish"]);

/** The wait for the first word, counted from the moment the AI is asked. The library's own first-piece wait starts only
 *  once the service has begun to reply, so an AI that never picks up would hold the chat to the end. */
export function firstWordWait(mostMs: number) {
  const late = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(timer);
  const start = () => { stop(); timer = setTimeout(() => late.abort(new Error(`no first word in ${mostMs} ms`)), mostMs); };
  /** Every piece passes here: a real one ends the wait, the end of a step starts it for the next. */
  const saw = (type: string) => { if (type === "finish-step") start(); else if (!NOT_YET.has(type)) stop(); };
  start();
  return { signal: late.signal, saw, stop };
}
