// The share picture's address and size. A record page's picture sits beside it: /results/horse/x/y has /results/picture/horse/x/y.
export const PICTURE = { width: 1080, height: 1080 } as const;
const NAME_MAX = 60;
const LINE_MAX = 110;

export type PictureFacts = { top: string; name: string; lines: string[]; figures: [string, string][]; source: string };

export const pictureHref = (page: string) => page.replace(/^\/results\//, "/results/picture/");
const short = (s: string, most: number) => (s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s);

/** Long names and lines are cut so they never run off the picture. Empty ones are left out. */
export function fitPicture(f: Omit<PictureFacts, "lines" | "figures"> & { lines: (string | null)[]; figures: [string, string | null][] }): PictureFacts {
  return { ...f, top: short(f.top, NAME_MAX), name: short(f.name, NAME_MAX), lines: f.lines.filter((l): l is string => Boolean(l)).map((l) => short(l, LINE_MAX)),
    figures: f.figures.filter((x): x is [string, string] => Boolean(x[1])) };
}
