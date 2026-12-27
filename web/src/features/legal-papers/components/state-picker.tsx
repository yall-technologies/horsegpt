"use client";
import { useRouter } from "next/navigation";
import { Field, Select } from "@/components/care/fields";

export function StatePicker({ states, current }: { states: [string, string][]; current: string }) {
  const router = useRouter();
  return (
    <div className="no-print"><Field label="State" htmlFor="sign-state">
      <Select id="sign-state" value={current} onChange={(e) => router.push(`/deal-papers/signs?state=${e.target.value}`)}><option value="" disabled>Pick a state</option>{states.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</Select>
    </Field></div>
  );
}
