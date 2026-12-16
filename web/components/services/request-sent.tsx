import Link from "next/link";
import { Icon } from "@/components/ui";

// What happens next, after a request is sent.
export function RequestSent({ ticketNo, dueAt, what }: { ticketNo?: number; dueAt?: string | null; what: string }) {
  const due = dueAt ? new Date(dueAt).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "within 2 business days";
  return (
    <div role="status" className="grid gap-3 rounded-[16px] border border-[#B9D8BF] bg-ok-soft p-4 md:p-5">
      <p className="flex items-center gap-2 text-[18px] font-semibold text-ok"><Icon name="check" />Your {what} request was sent{ticketNo ? ` (number ${ticketNo})` : ""}.</p>
      <ol className="grid list-decimal gap-1 pl-5">
        <li>A person on the HorseGPT team reads it and answers by {due}.</li>
        <li>We may ask a question or two. Answers show in <Link href="/services">Your requests</Link> and in your email.</li>
        <li>Nothing is charged and nothing is entered until you say yes.</li>
      </ol>
    </div>
  );
}
