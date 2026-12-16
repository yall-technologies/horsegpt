import { redirect } from "next/navigation";

// The course list lives on the Learn home (all courses, with topic filters), so there is one list to keep right.
export default async function CourseList({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  redirect(topic && /^[a-z_-]{1,40}$/.test(topic) ? `/learn?topic=${topic}` : "/learn");
}
