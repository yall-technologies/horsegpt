const UUID = /^(?:a-)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** The horse id inside a horse page address, or null for a registry id. */
export const ownRef = (ref: string): string | null => UUID.exec(ref)?.[1]?.toLowerCase() ?? null;
/** The address of a member's horse page. */
export const horsePage = (animalId: string) => `/horses/a-${animalId}`;
/** True for an address that is only the id, as older chat links are: the page sends it on to the right address. */
export const isBareId = (ref: string) => ownRef(ref) !== null && !ref.startsWith("a-");
