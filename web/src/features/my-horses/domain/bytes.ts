const BYTES_PER_MB = 1_000_000;

// Megabytes as the admin panel shows them, in bytes (decimal megabytes, as the screens have always said).
export const mbToBytes = (mb: number) => mb * BYTES_PER_MB;
