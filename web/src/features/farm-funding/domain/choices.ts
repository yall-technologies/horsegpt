export type Choice = { key: string; name: string };
/** An Admin list written "key=Name; key=Name". */
export const choicesIn = (words: string): Choice[] => words.split(";").flatMap((x) => {
  const at = x.indexOf("="), key = x.slice(0, at).trim().toLowerCase(), name = x.slice(at + 1).trim();
  return at > 0 && key && name ? [{ key, name }] : [];
});
export const nameOf = (list: readonly Choice[], key: string) => list.find((c) => c.key === key)?.name ?? key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
