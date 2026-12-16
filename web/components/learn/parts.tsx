import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Tabs } from "@/components/ui/tabs";

// Shared bits for the Learn screens.
export const LEARN_TABS = [
  { key: "videos", href: "/learn/videos", label: "Videos" },
  { key: "courses", href: "/learn/courses", label: "Courses" },
  { key: "quizzes", href: "/learn/quizzes", label: "Quizzes" },
  { key: "news", href: "/learn/news", label: "News and podcasts" },
  { key: "patterns", href: "/learn/patterns", label: "Patterns" },
];

export function LearnTabs({ current }: { current: string }) {
  return <Tabs label="Learn sections" items={LEARN_TABS} current={current} />;
}

export function NotOnYet({ what }: { what: string }) {
  return <EmptyState icon="book" title={`${what} isn't switched on yet`} body="This part of Learn is still being set up. Nothing is lost: check back soon." action={{ label: "Back to Learn", href: "/learn" }} />;
}

export function LoadFailed({ what }: { what: string }) {
  return <ErrorState title={`${what} didn't load.`} body="It may be a weak signal. Pull down or reload the page to try again." />;
}

export function Crumb({ href, label }: { href: string; label: string }) {
  return <p className="mb-1 text-[15px]"><Link href={href}>← {label}</Link></p>;
}
