const text = (v: unknown) => (typeof v === "string" && v ? [v] : []);

/** Every photo or paper on a record. A scanned Coggins keeps its paper under file_path; older records say filePath. Pure, unit-tested in tests/unit/latest-shots.test.mjs. */
export const recordPaths = (files: string[] | null | undefined, details: object | null | undefined) => {
  const d = (details ?? {}) as Record<string, unknown>;
  return [...new Set([...(files ?? []), ...text(d.filePath), ...text(d.file_path)])];
};
