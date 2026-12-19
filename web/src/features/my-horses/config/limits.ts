// Screen layout numbers and the claim proof size. Files per upload and file and photo sizes moved to Admin Studio
// settings in W4 (services/upload-limits.ts); the claim proof size moves with the claims queue panel (W10).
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
