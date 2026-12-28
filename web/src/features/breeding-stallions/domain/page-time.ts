/** A ?before= value the database can read, else null (the newest page). */
export const pageTime = (v: string | undefined) => (v && !Number.isNaN(Date.parse(v)) ? v : null);
