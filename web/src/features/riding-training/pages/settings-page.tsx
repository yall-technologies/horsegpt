import type { Metadata } from "next";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { SettingsForm } from "../components/settings/settings-form";
import { loadRideRules } from "../data/load-rules";
import { loadRidePrefs } from "../data/prefs";
import { getUnits } from "../data/units";
import { usualPrefs } from "../data/usual-prefs";

export const rideSettingsMetadata: Metadata = { title: "Riding settings" };

export async function RideSettingsPage() {
  const [prefs, usual, units, rules] = await Promise.all([loadRidePrefs(), usualPrefs(), getUnits(), loadRideRules()]);
  return (
    <>
      <PageHeader title="Riding settings" sub="Who sees your rides, rest days, spoken updates, battery and your hidden zone." />
      {usual ? <Card className="max-w-[640px]"><SettingsForm prefs={prefs} usual={usual} units={units} voice={rules.on.voice} /></Card>
        : <ErrorState title="Your settings didn't load." body="Reload the page to try again. Nothing was changed." />}
    </>
  );
}
