import { getMe } from "@/lib/supabase/server";
import { exportMyData } from "@/lib/data/support";

// "Download my data": everything the signed-in member can read about themselves, as one JSON file.
export async function GET() {
  const me = await getMe();
  if (!me) return new Response("Sign in first", { status: 401 });
  const data = await exportMyData();
  if (!data) return new Response("Sign in first", { status: 401 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="horsegpt-my-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
