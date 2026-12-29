/** An Admin list setting, "Gold; Silver; Bronze", as its items. */
export const listItems = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);
