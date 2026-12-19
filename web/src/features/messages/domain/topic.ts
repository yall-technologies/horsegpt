// Topic tags typed as "Trailer, Saturday": trimmed, lower case, no repeats (the database keeps at most ten).
export const readTags = (text: string): string[] =>
  [...new Set(text.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];

// The topic tabs split into open, closed and Older topics (no post for the Admin's number of days).
export function splitTopics<T extends { closed: boolean; older: boolean }>(list: T[]): { open: T[]; closed: T[]; older: T[] } {
  return { open: list.filter((t) => !t.closed && !t.older), closed: list.filter((t) => t.closed), older: list.filter((t) => !t.closed && t.older) };
}
