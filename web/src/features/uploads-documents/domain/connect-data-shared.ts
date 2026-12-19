import "server-only";

// Connections: barn cameras (horsegpt.barn_cameras), calendar feed links (horsegpt.calendar_feeds via
// calendar_feed_create / calendar_feed_revoke), and imports into training_logs, animals and care_records.

// ---- barn cameras --------------------------------------------------------------------------------
export type CameraKind = "hls" | "mjpeg" | "image" | "page";

export type Camera = { id: string; mine: boolean; name: string; streamUrl: string; kind: CameraKind; barnId: string | null; animalId: string | null; createdAt: string };

export type CamRow = { id: string; created_by: string; name: string; stream_url: string; kind: CameraKind; barn_id: string | null; animal_id: string | null; created_at: string };

export const CAM_COLS = "id,created_by,name,stream_url,kind,barn_id,animal_id,created_at";

export const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export const toCam = (r: CamRow, me: string | null): Camera => ({
  id: r.id, mine: r.created_by === me, name: r.name, streamUrl: r.stream_url, kind: r.kind, barnId: r.barn_id, animalId: r.animal_id, createdAt: r.created_at,
});
