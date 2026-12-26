const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Checked before asking the database, so a bad address is "not found" and never an error. */
export const isMadeId = (id: string) => ID.test(id);
