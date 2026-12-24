"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ZERO_TAGS = 0;

function parseTaggedUuids(raw: string): string[] {
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => UUID_PATTERN.test(part));
}

export async function createPost(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) redirect("/sign-in");

  const body = String(form.get("body") ?? "");
  const media = String(form.get("media_kind") ?? "none");
  const postedAsRaw = String(form.get("posted_as_thing_uuid") ?? "").trim();
  const postedAsKind = String(form.get("posted_as_kind") ?? "").trim() || null;
  const taggedEntityUuids = parseTaggedUuids(String(form.get("tagged_entity_uuids") ?? ""));
  const postedAsThingUuid = UUID_PATTERN.test(postedAsRaw) ? postedAsRaw : null;

  const sb = await supabaseServer();
  if (postedAsThingUuid || taggedEntityUuids.length > ZERO_TAGS) {
    await sb.rpc("corral_create_post_as_page", {
      p_body: body,
      p_media_kind: media,
      p_media_path: null,
      p_group: null,
      p_posted_as_thing_uuid: postedAsThingUuid,
      p_posted_as_kind: postedAsKind,
      p_tagged_entity_uuids: taggedEntityUuids,
    });
  } else {
    await sb.rpc("corral_create_post", {
      p_body: body,
      p_media_kind: media,
      p_media_path: null,
      p_group: null,
    });
  }

  revalidatePath("/corral");
  revalidatePath("/feed");
  redirect("/corral");
}
