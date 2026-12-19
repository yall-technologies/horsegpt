// A shared spot in a conversation, and the plain link that opens it in the phone's map app.
export type SharedLocation = {
  message_id: string; kind: "pin" | "live"; lat: number | null; lng: number | null; label: string | null;
  expires_at: string | null; live: boolean; mine: boolean; updated_at: string;
};

const ZOOM = 16;
export const mapHref = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${ZOOM}/${lat}/${lng}`;

// Admin's live-location choices ("15,60,480") as minutes.
export const parseMinutes = (value: unknown): number[] =>
  typeof value === "string" ? value.split(",").map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0) : [];
