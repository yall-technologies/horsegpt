import Link from "next/link";
import type { Metadata } from "next";
import { Card, Icon, PageHeader } from "@/components/ui";
import { CustomRequestForm } from "@/components/services/custom-form";

export const metadata: Metadata = { title: "Custom software and white-label" };

export default function CustomSoftwarePage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <div>
        <Link href="/services" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Services</Link>
        <PageHeader title="Custom software and white-label" sub="For breed and discipline associations, show producers, big barns and horse businesses." />
      </div>
      <Card tone="cream" className="grid gap-3">
        <h2 className="text-[18px]">What we can build</h2>
        <ul className="grid gap-2 text-[15.5px]">
          <li><span className="font-semibold">White-label app.</span> HorseGPT under your name and colors for your members.</li>
          <li><span className="font-semibold">Custom features.</span> Something your show, association or barn needs that HorseGPT doesn&rsquo;t do yet.</li>
          <li><span className="font-semibold">Connections.</span> Link your entry, results or registry system so data moves both ways.</li>
        </ul>
        <h2 className="text-[18px]">What happens next</h2>
        <p className="text-[15.5px]">A person on our team reads your request and answers within 2 business days to set up a short call. Pricing is worked out with you after that call; nothing is charged by sending this form.</p>
      </Card>
      <CustomRequestForm />
    </div>
  );
}
