// Byte markers of the photo and video formats members send. Format facts, not settings.
export const JPEG = { mark: 0xff, start: 0xd8, app1: 0xe1, app13: 0xed, scan: 0xda, minBytes: 4, headBytes: 4 } as const;
export const RIFF = { chunkHead: 8, fileHead: 12, sizeAt: 4, brandAt: 8, exifFlag: 0x08, xmpFlag: 0x04 } as const;
export const PNG = { headBytes: 8, typeAt: 4, dataAt: 8, frameBytes: 12 } as const;
/** The boxes of a video or HEIC file. lociBytes is the smallest box that can hold a place. */
export const BOX = { nameAt: 4, brandAt: 8, headBytes: 8, wideHeadBytes: 16, lociBytes: 28 } as const;
export const HEIC_BRANDS = ["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1", "avif", "avis"] as const;
export const TIFF = {
  bigEndian: "MM\0*", littleEndian: "II*\0", firstListAt: 4, headBytes: 8, entryBytes: 12, countBytes: 2,
  typeAt: 2, countAt: 4, valueAt: 8, inlineBytes: 4, orientation: 0x0112, gps: 0x8825, shortType: 3, upright: 1, sideways: 8,
} as const;
const BYTE = 1;
const SHORT = 2;
const LONG = 4;
const PAIR = 8;
/** Bytes per value, by TIFF field type (1 to 12). */
export const TIFF_TYPE_BYTES = [0, BYTE, BYTE, SHORT, LONG, PAIR, BYTE, BYTE, SHORT, LONG, PAIR, LONG, PAIR] as const;
export const EXIF_HEAD = "Exif\0\0";
export const PRINTABLE_SPACE = 0x20;
