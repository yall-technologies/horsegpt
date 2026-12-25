import { redirect } from "next/navigation";
import { TrackOnView } from "@features/admin-support";
import { getMe } from "@core/supabase/server";

export async function SetupLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/sign-in?next=/setup");
  return <>{me.setupDone ? null : <TrackOnView event="signup_finished" once={`signup:${me.memberNo}`} />}{children}</>;
}
