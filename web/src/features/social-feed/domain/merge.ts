/** Two lists of things with a date as one, newest first. */
export function mergeByDate<A extends { created_at: string }, B extends { created_at: string }>(a: A[], b: B[]): (A | B)[] {
  return [...a, ...b].sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at));
}
