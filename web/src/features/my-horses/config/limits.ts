// Product numbers My Horses uses today, named in one place. Build package W4 moves each into a database setting
// edited in Admin Studio (StableBook spec 9.2 and 9.3); until then they keep today's behaviour unchanged.
export const FILES_PER_UPLOAD = 20;
export const HORSE_FILE_MAX_BYTES = 50_000_000;
export const HORSE_FILE_MAX_MB = 50;
export const HORSE_PHOTO_MAX_BYTES = 5_000_000;
export const HORSE_PHOTO_MAX_MB = 5;
export const CLAIM_PROOF_MAX_BYTES = 10_485_760;
export const FOALS_SHOWN = 12;
export const PROGRAMS_SHOWN = 50;
// Screen layout (not limits): how many recent horses jump to the top, and when the list gets a filter and jump bar.
export const RECENT_HORSES = 4;
export const LIST_JUMP_AFTER = 12;
export const LIST_FILTER_AFTER = 6;
// Photo shrink before upload: longest side in pixels and JPEG quality (format, not a limit).
export const PHOTO_EDGE_PX = 1600;
export const PHOTO_JPEG_QUALITY = 0.85;
// Trust level the database gives a result with no proof yet.
export const UNPROVEN_TRUST = 5;
