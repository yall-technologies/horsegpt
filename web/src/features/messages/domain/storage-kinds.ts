// The kinds the storage screen groups my uploads by (the database sorts files by their type the same way).
export const STORAGE_KINDS = ["photos", "videos", "voice", "files"] as const;
export type StorageKind = (typeof STORAGE_KINDS)[number];
export const KIND_LABEL: Record<StorageKind, string> = { photos: "Photos", videos: "Videos", voice: "Voice messages", files: "Files" };

const UNITS = ["bytes", "KB", "MB", "GB", "TB"];
export const STEP = 1024;
export const BYTES_PER_GB = STEP * STEP * STEP;
const ROUND_BELOW = 10;

// 1536 -> "1.5 KB"; one decimal under 10, whole numbers above.
export function sizeLabel(bytes: number): string {
  let v = Math.max(0, bytes);
  let u = 0;
  while (v >= STEP && u < UNITS.length - 1) { v /= STEP; u += 1; }
  return `${u === 0 || v >= ROUND_BELOW ? Math.round(v) : v.toFixed(1)} ${UNITS[u]}`;
}
