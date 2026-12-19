import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

export async function SetupLayout({ children }: { children: React.ReactNode }) {
  if (!(await getMe())) redirect("/sign-in?next=/setup");
  return <>{children}</>;
}
