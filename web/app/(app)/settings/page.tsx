import type { Metadata } from "next";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { BarnForm, UnitsForm } from "@/components/riding/settings-forms";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { getSettings } from "@/lib/data/riding";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Settings" sub="Units for every screen, and where your barn is for the weather." />
      {s.state === "missing" ? <NotSwitchedOn what="Saving settings" /> : (
        <div className="grid max-w-3xl gap-6">
          {s.state === "error" && <ErrorState title="Your settings didn't load." body="We're showing US units until they do. Reload to try again." />}
          <section aria-labelledby="h-units" className="rounded-[16px] border border-line bg-card p-4 md:p-6">
            <h2 id="h-units" className="mb-4">Units</h2>
            <UnitsForm units={s.units} />
          </section>
          <section id="barn" aria-labelledby="h-barn" className="rounded-[16px] border border-line bg-card p-4 md:p-6">
            <h2 id="h-barn" className="mb-4">Barn location (for weather)</h2>
            <BarnForm current={s.barn} />
          </section>
        </div>
      )}
    </>
  );
}
