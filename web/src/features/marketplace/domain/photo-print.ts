// A photo's print: is each point brighter than the one to its right? It survives resizing, recompressing and small edits.
const PRINT_SIDE = 16;
const PLAIN_UNDER = 8;
/** The tiny grey picture a print is read from: one column wider than the print. */
export const PRINT_GRID = { width: PRINT_SIDE + 1, height: PRINT_SIDE } as const;
export type PhotoPrint = { bits: string; plain: boolean };

/** Reads the print from grey pixels laid out row by row on PRINT_GRID. Plain means there is too little in it to compare. */
export function photoPrint(grey: Uint8Array): PhotoPrint {
  const { width, height } = PRINT_GRID;
  if (grey.length !== width * height) throw new Error("photoPrint needs one grey value per grid point");
  let bits = "";
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < PRINT_SIDE; x++) bits += (grey[y * width + x] ?? 0) > (grey[y * width + x + 1] ?? 0) ? "1" : "0";
  }
  const on = bits.split("1").length - 1;
  return { bits, plain: on < PLAIN_UNDER || bits.length - on < PLAIN_UNDER };
}
