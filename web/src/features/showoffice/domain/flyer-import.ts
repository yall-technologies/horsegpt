export type FlyerDraft = {
  title: string;
  town: string | null;
  startsOn: string;
  classes: string[];
};

const TOWN_PREFIX = "town:";
const DATE_PREFIX = "date:";
const CLASS_PREFIX = "class:";

export function parseFlyerText(raw: string): FlyerDraft {
  const lines = raw.split("\n").map((line) => line.trim()).filter(Boolean);
  const title = lines[0] ?? "Untitled show";
  const townLine = lines.find((line) => line.toLowerCase().startsWith(TOWN_PREFIX));
  const dateLine = lines.find((line) => line.toLowerCase().startsWith(DATE_PREFIX));
  const classes = lines.filter((line) => line.toLowerCase().startsWith(CLASS_PREFIX)).map((line) => line.slice(CLASS_PREFIX.length).trim());
  return {
    title,
    town: townLine ? townLine.slice(TOWN_PREFIX.length).trim() : null,
    startsOn: dateLine ? dateLine.slice(DATE_PREFIX.length).trim() : "",
    classes,
  };
}
