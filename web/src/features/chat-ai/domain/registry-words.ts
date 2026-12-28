// The registry's own short codes for a horse's color, in full, so an AI doesn't have to guess that "b" is bay.
const COLORS: Readonly<Record<string, string>> = { b: "bay", bl: "blue", blk: "black", br: "brown", buck: "buckskin", ch: "chestnut", crem: "cremello",
  dk: "dark", dkb: "dark bay", gr: "gray", grul: "grullo", liv: "liver", ov: "overo", pal: "palomino", pint: "pinto", rd: "red", ro: "roan", sor: "sorrel", tob: "tobiano", w: "white" };

/** A horse's color and sex in plain words; what the registry leaves blank is said to be blank. */
export const registryWords = (horse: { color: string | null; sex: string | null }) => ({
  color: horse.color ? horse.color.replace(/[a-z]+/gi, (code) => COLORS[code.toLowerCase()] ?? code) : "not recorded",
  sex: horse.sex || "not recorded",
});
