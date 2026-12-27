"use server";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

/** Says which stall or area a camera looks at. Only the person who added the camera can. */
export async function putCamera(camera: string, place: string | null): Promise<Told> {
  if (!isId(camera) || (place && !isId(place))) return { ok: false, message: "Reload the page and try again." };
  return told(await send("barn_cameras", (sb) => sb.from("barn_cameras").update({ place_id: place }).eq("id", camera).select("id").single()), place ? "The camera is on this area now." : "Taken off this area.");
}
