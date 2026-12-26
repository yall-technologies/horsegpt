/** One photo as the gallery shows it. id is null for a main photo from before the gallery. */
export type GalleryPhoto = { id: string | null; path: string; caption: string | null; takenOn: string | null; main: boolean; url: string | null; mine: boolean };
