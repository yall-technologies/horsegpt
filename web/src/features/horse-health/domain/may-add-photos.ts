type Horse = { owner_id: string; visibility: string; hidden_at: string | null };
/** Files go on a horse from its owner, or from anybody who may change it when members can see the horse. The database holds the same rule for every upload. */
export const mayAddPhotos = (horse: Horse | null, me: string | null) => Boolean(horse && me && (horse.owner_id === me || (horse.visibility === "members" && !horse.hidden_at)));
