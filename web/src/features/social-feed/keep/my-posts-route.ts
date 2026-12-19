import "server-only";
import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";

// Download my posts (body, media paths, dates) as a file. Only my own rows; row security still applies.
export async function myPostsGet() {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const sb = await supabaseServer();
  const { data, error } = await sb.from("posts").select("id,body,media,audience,status,created_at").eq("author", me.userId).order("created_at");
  if (error) return NextResponse.json({ error: "That didn't load. Try again." }, { status: 502 });
  return new NextResponse(JSON.stringify({ posts: data ?? [] }), {
    headers: { "content-type": "application/json", "content-disposition": "attachment; filename=\"my-posts.json\"" },
  });
}
