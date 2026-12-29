// Who a notice goes to. The screen has one picker; the database takes an audience and maybe a class.

/** The longest notice the database keeps. */
export const NOTICE_LETTERS = 300;

export const AUDIENCES = [
  ["entered", "Everyone entered"],
  ["not_checked_in", "Not checked in yet"],
  ["owing", "Still owing money"],
  ["staff", "Staff"],
] as const;

export type Audience = (typeof AUDIENCES)[number][0];

const CLASS_PICK = /^class:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function parseAudience(v: string): { audience: Audience; classId: string | null } | null {
  const klass = CLASS_PICK.exec(v)?.[1];
  if (klass) return { audience: "entered", classId: klass };
  const hit = AUDIENCES.find(([k]) => k === v)?.[0];
  return hit ? { audience: hit, classId: null } : null;
}

export function audienceWords(audience: string, className: string | null): string {
  if (className) return `Class: ${className}`;
  return AUDIENCES.find(([k]) => k === audience)?.[1] ?? "Riders";
}
