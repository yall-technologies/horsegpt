import type { Metadata } from "next";
import { DrawLand } from "@core/map/draw-land";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { AcreTabs } from "./acre-tabs";

export const measureMetadata: Metadata = { title: "Measure land" };
export function MeasurePage() {
  return (
    <AppSwitch on="app_acrebook" name="AcreBook">{() => (
      <div className="mx-auto grid max-w-3xl gap-8">
        <div className="min-w-0"><PageHeader title="Measure" sub="Tap the map to measure. Nothing here is saved, and it isn't a survey." /><AcreTabs current="measure" /></div>
        <section className="grid gap-3" aria-labelledby="size"><h2 id="size">How many acres</h2><DrawLand label="Map to measure acres on" /></section>
        <section className="grid gap-3" aria-labelledby="far"><h2 id="far">How long a fence</h2><DrawLand closed={false} label="Map to measure a fence on" /></section>
      </div>
    )}</AppSwitch>
  );
}
