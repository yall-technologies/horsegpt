type Reads = Record<string, () => Promise<unknown>>;
export type Started<T extends Reads> = { [K in keyof T]: ReturnType<T[K]> };

/** Starts every read now, side by side, and hands back one promise for each. Whoever waits for a read gets its answer or
 *  its error. A read nobody waits for (the question was refused, or a button answered it) may fail without a sound. */
export function startTogether<T extends Reads>(reads: T): Started<T> {
  const started = Object.fromEntries(Object.entries(reads).map(([name, read]) => [name, read()])) as Started<T>;
  for (const one of Object.values(started)) one.catch(() => {});
  return started;
}
