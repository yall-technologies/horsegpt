import Link from "next/link";
import type { Metadata } from "next";
import { myJobPages } from "@/lib/data/jobs";
import { supabaseServer } from "@/lib/supabase/server";
import { EmptyState, Icon, PageHeader } from "@/components/ui";
import { JobForm } from "@/components/jobs/job-form";

export const metadata: Metadata = { title: "Post a job" };
const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function NewJobPage() {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const { data: adult, error } = auth.user ? await sb.rpc("is_confirmed_adult", { p_user: auth.user.id }) : { data: false, error: null };
  const pages = await myJobPages();
  const today = new Date();
  const back = <Link href="/jobs" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Horse jobs</Link>;
  if (!error && adult !== true) {
    return (
      <div className="mx-auto grid max-w-[680px] gap-4">
        <div>{back}</div>
        <EmptyState icon="shield" title="Job posts are for members 18 or older"
          body="You can still read the jobs board. If you are 18 or older, contact support and we'll update your account."
          action={{ label: "See open jobs", href: "/jobs" }} />
      </div>
    );
  }
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <div>{back}<PageHeader title="Post a job" sub="People answer by HorseGPT message, so your phone number and email stay private." /></div>
      <JobForm pages={pages.map((p) => ({ id: p.id, name: p.name }))} minDate={iso(today)}
        maxDate={iso(new Date(today.getTime() + 90 * 86_400_000))} defaultDate={iso(new Date(today.getTime() + 30 * 86_400_000))} />
    </div>
  );
}
