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

/** What the form shows again when a post didn't save, so nothing typed is lost. */
export type PostState = { error?: string; body?: string; media?: string };

const WHY: readonly (readonly [string, string])[] = [
  ["HG_TOO_MANY_TAGS", "Not posted. That's too many tags for one post. Take some off and share again."],
  ["HG_TAG_NOT_ALLOWED", "Not posted. One of the tags can't be used. Take it off and share again."],
  ["Not authorized to post as", "Not posted. You can't post as that page."],
];
const NOT_POSTED = "Not posted. Check your signal and tap Share again.";

export async function createPost(_: PostState, form: FormData): Promise<PostState> {
  const me = await getMe();
  if (!me) redirect("/sign-in");

  const body = String(form.get("body") ?? "");
  const media = String(form.get("media_kind") ?? "none");
  const postedAsRaw = String(form.get("posted_as_thing_uuid") ?? "").trim();
  const postedAsKind = String(form.get("posted_as_kind") ?? "").trim() || null;
  const taggedEntityUuids = parseTaggedUuids(String(form.get("tagged_entity_uuids") ?? ""));
  const postedAsThingUuid = UUID_PATTERN.test(postedAsRaw) ? postedAsRaw : null;

  const refRaw = String(form.get("post_ref") ?? "");
  const ref = UUID_PATTERN.test(refRaw) ? refRaw : null;

  const sb = await supabaseServer();
  const { error } = postedAsThingUuid || taggedEntityUuids.length > ZERO_TAGS
    ? await sb.rpc("corral_create_post_as_page", {
      p_body: body,
      p_media_kind: media,
      p_media_path: null,
      p_group: null,
      p_posted_as_thing_uuid: postedAsThingUuid,
      p_posted_as_kind: postedAsKind,
      p_tagged_entity_uuids: taggedEntityUuids,
      p_client_ref: ref,
    })
    : await sb.rpc("corral_create_post", {
      p_body: body,
      p_media_kind: media,
      p_media_path: null,
      p_group: null,
      p_client_ref: ref,
    });
  if (error) {
    console.error("[corral] post not saved:", error.message);
    return { error: WHY.find(([code]) => error.message.includes(code))?.[1] ?? NOT_POSTED, body, media };
  }

  revalidatePath("/corral");
  revalidatePath("/feed");
  redirect("/corral");
}
