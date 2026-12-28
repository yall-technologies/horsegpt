// The pedigree picture, in pixels. Columns and rows are fixed, so more generations make a bigger picture, never a tighter one.
export const CHART = {
  column: 300, columnGap: 20, row: 32, rowGap: 4, tallest: 64, least: 800, margin: 40, header: 90, footer: 60,
  titleFont: 40, titleMost: 60, font: 18, lineHeight: 1.2, footerFont: 22, pad: 10, radius: 8, border: 1,
  // An average letter's width as a share of its size, on the wide side so capitals still fit.
  letter: 0.68,
} as const;
// Quiet Barn, the same as the share picture.
export const INKS = { cream: "#F8F4EA", card: "#FFFFFF", line: "#D9D2C0", ink: "#095751", teal: "#0B6E66", muted: "#45504E" } as const;
