import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { mayAddPhotos } from "../domain/may-add-photos";

/** What the signed-in member may do with one horse's health records. The database holds the rule; this only picks the buttons. */
export const viewerOf = cache(async (animalId: string) => {
  const { sb, userId } = await db();
  if (!userId) return { me: null, owns: false, canEdit: false, addsPhotos: false };
  const [owns, edits, horse] = await Promise.all([
    sb.rpc("horse_owner_or_parent", { p_animal: animalId }), sb.rpc("can_edit_horse", { p_animal: animalId, p_area: "health" }),
    sb.from("animals").select("owner_id,visibility,hidden_at").eq("id", animalId).maybeSingle(),
  ]);
  return { me: userId, owns: owns.data === true, canEdit: edits.data === true, addsPhotos: mayAddPhotos(horse.data, userId) };
});
export type Viewer = Awaited<ReturnType<typeof viewerOf>>;

/** May I still see this horse's health records? A link I made works only while I can. Null when the answer didn't come. */
export const seesHealth = cache(async (animalId: string): Promise<boolean | null> =>
  (await (await db()).sb.rpc("can_see_horse", { p_animal: animalId, p_area: "health" })).data);

/** Notes back through a link are for adults: nobody unknown writes to a member under 18. The database refuses it too. */
export const amAdult = cache(async () => {
  const { sb, userId } = await db();
  return userId ? (await sb.rpc("is_adult_account", { p_user: userId })).data === true : false;
});
