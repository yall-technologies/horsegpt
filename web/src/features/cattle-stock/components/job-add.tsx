"use client";
import { Card } from "@core/ui/card";
import { putOnJobAction } from "../actions/put-on-job";
import { StockForm } from "./stock-form";
import { StockPicker, type PickAnimal } from "./stock-picker";
import { TargetFields, type HerdOption } from "./target-fields";

// Put animals on the job by herd or tag, or take some off.
export function JobAdd({ jobId, rows, herds, onJob }: { jobId: string; rows: PickAnimal[]; herds: HerdOption[]; onJob: PickAnimal[] }) {
  return (
    <Card className="grid gap-4">
      {rows.length === 0 ? <p className="text-muted">Every animal that can go is already on this job.</p> : (
        <StockForm action={putOnJobAction} submit="Put on the job" icon="plus" variant="secondary" hidden={{ job: jobId, way: "in" }}>
          <TargetFields target={{ rows, herds }} />
        </StockForm>
      )}
      {onJob.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Take animals off</summary>
          <StockForm action={putOnJobAction} submit="Take off the job" variant="secondary" hidden={{ job: jobId, way: "out" }} className="mt-2">
            <StockPicker rows={onJob} label="Animals on this job" />
          </StockForm>
        </details>
      )}
    </Card>
  );
}
