import "server-only";
import { getMe } from "@core/supabase/server";
import { directoryData } from "@features/directory-services/server";
import { exportMyData } from "../server/support";

// "Download my data": everything the signed-in member can read about themselves, as one JSON file.
const BARE_10 = 10;
export async function supportDataExport() {
  const me = await getMe();
  if (!me) return new Response("Sign in first", { status: 401 });
  const [data, directory] = await Promise.all([exportMyData(), directoryData()]);
  if (!data) return new Response("Sign in first", { status: 401 });
  const day = new Date().toISOString().slice(0, BARE_10);
  return new Response(JSON.stringify({ ...data, directory }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="horsegpt-my-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
