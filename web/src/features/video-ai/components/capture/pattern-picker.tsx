"use client";
import { Field, Select } from "@/components/care/fields";
import type { Pattern } from "../../domain/run-types";
import type { RunDetails } from "./use-run-details";

type Props = { id: string; patterns: Pattern[]; details: RunDetails; change: (part: Partial<RunDetails>) => void };

export function PatternPicker({ id, patterns, details, change }: Props) {
  const sizes = patterns.find((p) => p.key === details.pattern)?.sizes ?? [];
  if (!patterns.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Pattern" htmlFor={`${id}-pattern`}>
        <Select id={`${id}-pattern`} value={details.pattern} onChange={(e) => change({ pattern: e.target.value, size: patterns.find((p) => p.key === e.target.value)?.sizes[0]?.key ?? "" })}>
          {patterns.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
        </Select>
      </Field>
      {sizes.length > 1 && (
        <Field label="Size" htmlFor={`${id}-size`}>
          <Select id={`${id}-size`} value={details.size} onChange={(e) => change({ size: e.target.value })}>
            {sizes.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          </Select>
        </Field>
      )}
    </div>
  );
}
