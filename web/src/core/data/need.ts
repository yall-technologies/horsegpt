// The one way to read a value that the shape says may be missing but the logic says must be there.
// Throws with the name of what was missing, so a bad input fails loudly instead of as "undefined".
export function need<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) throw new Error(`Missing: ${what}`);
  return value;
}
