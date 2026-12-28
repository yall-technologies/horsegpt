/** Lists an admin keeps as "code: Name; code: Name" in one setting. */
export type Choice = { code: string; name: string };

export function choicesOf(setting: string): Choice[] {
  return setting.split(";").flatMap((part) => {
    const at = part.indexOf(":");
    const code = part.slice(0, at).trim(), name = part.slice(at + 1).trim();
    return at > 0 && /^[a-z_]{2,30}$/.test(code) && name ? [{ code, name }] : [];
  });
}
export const nameOf = (choices: readonly Choice[], code: string): string => choices.find((c) => c.code === code)?.name ?? code.replaceAll("_", " ");
