import "server-only";
import { headers } from "next/headers";
import { studioHost } from "../domain/host";

export async function isStudioRequest() {
  return studioHost((await headers()).get("host"));
}
