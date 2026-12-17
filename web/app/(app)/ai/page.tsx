import { redirect } from "next/navigation";

// No list at /ai: the AI's actions are listed on AI activity.
export default function Page() {
  redirect("/ai/activity");
}
