const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a database id (UUID). Pure. */
export const isUuid = (v: string): boolean => UUID.test(v);
