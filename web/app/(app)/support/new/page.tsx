import type { Metadata } from "next";
import Link from "next/link";
import { TOPICS } from "@/lib/data/support";
import { safeBack } from "@features/trust-safety";
import { PageHeader } from "@/components/ui";
import { ContactForm } from "@/components/support/contact-form";

export const metadata: Metadata = { title: "Contact support" };

export default async function NewTicket({ searchParams }: { searchParams: Promise<{ from?: string; topic?: string }> }) {
  const { from, topic } = await searchParams;
  const page = from ? safeBack(from, "") || null : null;
  const start = TOPICS.some(([v]) => v === topic) ? topic : undefined;
  return (
    <div className="max-w-2xl">
      <p className="mb-2"><Link href="/support" className="inline-flex min-h-11 items-center">Back to help and support</Link></p>
      <PageHeader title="Contact support" sub="A person at HorseGPT reads this. A copy goes to support@horsegpt.com." />
      <ContactForm topics={TOPICS} page={page} startTopic={start} />
    </div>
  );
}
