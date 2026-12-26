type Read = { any: boolean; failed: boolean; horse: string; nothing: string };

/** What a horse lookup says when it has nothing to give: that it didn't load, or `found: 0`, so no answer rests on it. Null when there is something. */
export function nothingOn({ any, failed, horse, nothing }: Read): { error: string } | { found: 0; horse: string; note: string } | null {
  if (any) return null;
  return failed ? { error: `${horse}'s record didn't load. Tell the member to try again in a minute.` } : { found: 0, horse, note: nothing };
}
