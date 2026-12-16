import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Set up your profile" };

export default async function SetupLayout({ children }: { children: React.ReactNode }) {
  if (!(await getMe())) redirect("/sign-in?next=/setup");
  return <>{children}</>;
}
