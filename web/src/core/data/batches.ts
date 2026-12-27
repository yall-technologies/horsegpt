// A read that names its rows puts every name in the web address, and the database's front door refuses an address past
// about 8,000 letters. So a long list is read in parts.
export const NAMES_A_READ = 100;

export function batches<T>(all: readonly T[], size = NAMES_A_READ): T[][] {
  return Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));
}
