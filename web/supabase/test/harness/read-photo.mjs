// What the server does before an ad goes live: stores the photo's print. Each test photo gets its own random print.
import { randomBytes, randomUUID } from "node:crypto";

const PRINT_BYTES = 32;

/** Run as the owner; the caller switches back to the seller. */
export async function readPhoto(db, path) {
  const print = [...randomBytes(PRINT_BYTES)].map((b) => b.toString(2).padStart(8, "0")).join("");
  await db.query(`insert into horsegpt.listing_photo_hashes (path, listing_id, owner_id, phash) values ($1, $2, $3, $4::text::bit(256)) on conflict (path) do nothing`,
    [path, randomUUID(), path.split("/")[0], print]);
}
