/** Passes an answer through, asking every few moments whether it may go on. A failed check counts as a stop. */
export function cutWhenStopped(body: ReadableStream<Uint8Array>, stopped: () => Promise<boolean>, everyMs: number): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let timer: ReturnType<typeof setInterval> | undefined;
  return new ReadableStream<Uint8Array>({
    start() {
      timer = setInterval(async () => {
        if (!(await stopped().catch(() => true))) return;
        clearInterval(timer);
        await reader.cancel("stopped").catch(() => undefined);
      }, everyMs);
    },
    async pull(out) {
      try {
        const { done, value } = await reader.read();
        if (!done) return out.enqueue(value);
        clearInterval(timer);
        out.close();
      } catch (e) {
        clearInterval(timer);
        out.error(e);
      }
    },
    cancel(why) {
      clearInterval(timer);
      return reader.cancel(why);
    },
  });
}
