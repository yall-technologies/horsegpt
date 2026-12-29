import { NotSwitchedOn } from "@/components/riding/dialog";
import { BarnForm, UnitsForm } from "@/components/riding/settings-forms";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { MeetSettings } from "@/components/meet/meet-settings";
import { CalendarLinkCard } from "@/components/barn/calendar-link";
import { listFeeds, myBarns } from "@/lib/data/barn-team";
import { getSettings } from "@/lib/data/riding";
import { SettingsLinks } from "./settings-links";
import { FaceIdSection } from "./face-id-section";
import { UsageChoice } from "./usage-choice";

const BARE_10 = 10;
export async function SettingsPage() {
  const [s, feeds, barns] = await Promise.all([getSettings(), listFeeds(), myBarns()]);
  const barnName = new Map(barns.rows.map((b) => [b.barn_id, b.name]));
  const day = (iso: string | null) => (iso ? iso.slice(0, BARE_10) : null);
  return (
    <>
      <PageHeader title="Settings" sub="Units for every screen, where your barn is for the weather, and your phone calendar link." />
      <div className="grid max-w-3xl gap-6">
        <SettingsLinks />
      <>
          {s.state === "error" && <ErrorState title="Your settings didn't load." body="We're showing US units until they do. Reload to try again." />}
          <section aria-labelledby="h-units" className="rounded-[16px] border border-line bg-card p-4 md:p-6">
            <h2 id="h-units" className="mb-4">Units</h2>
            <UnitsForm units={s.units} />
          </section>
          <section id="barn" aria-labelledby="h-barn" className="rounded-[16px] border border-line bg-card p-4 md:p-6">
            <h2 id="h-barn" className="mb-4">Barn location (for weather)</h2>
            <BarnForm current={s.barn} />
          </section>
        </>
        <FaceIdSection />
        <section id="privacy" aria-labelledby="h-privacy" className="rounded-[16px] border border-line bg-card p-4 md:p-6">
          <h2 id="h-privacy" className="mb-4">Privacy choices</h2>
          <UsageChoice />
        </section>
        <MeetSettings />
        <section id="calendar-link" aria-labelledby="h-cal" className="rounded-[16px] border border-line bg-card p-4 md:p-6">
          <h2 id="h-cal" className="mb-4">Phone calendar link</h2>
          {feeds.state === "missing" ? <NotSwitchedOn what="Calendar links" />
            : feeds.state === "error" ? <ErrorState title="Your calendar links didn't load." body="Reload to try again." />
            : <CalendarLinkCard barns={barns.rows.map((b) => ({ id: b.barn_id, name: b.name }))}
                feeds={feeds.rows.map((f) => ({ id: f.id, label: f.label, barnName: f.barn_id ? barnName.get(f.barn_id) ?? "a barn" : null, created: day(f.created_at) ?? "", lastUsed: day(f.last_used_at) }))} />}
        </section>
      </div>
    </>
  );
}
