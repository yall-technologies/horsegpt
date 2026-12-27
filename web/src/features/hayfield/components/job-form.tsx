import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { saveJob } from "../actions/save-job";
import { FIELD, JOB_KIND } from "../config/limits";

export function JobForm({ field, today }: { field: string; today: string }) {
  return (
    <ActionForm action={saveJob} submit="Save job" hidden={{ field_id: field }} className="gap-4">
      <Box label="Job" htmlFor="job-kind"><Select id="job-kind" name="kind">{Object.entries(JOB_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="Is it done or planned?" htmlFor="job-when"><Select id="job-when" name="when"><option value="done">Done</option><option value="planned">Planned</option></Select></Box>
      <Box label="Day" htmlFor="job-on"><TextInput id="job-on" type="date" name="on" required defaultValue={today} /></Box>
      <Box label="Title" htmlFor="job-title" hint="Blank uses the job's name."><TextInput id="job-title" name="title" maxLength={FIELD.title} /></Box>
      <Box label="Product used" htmlFor="job-product"><TextInput id="job-product" name="product" maxLength={FIELD.title} placeholder="Name on the bag or jug" /></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Amount used" htmlFor="job-amount"><TextInput id="job-amount" name="amount" inputMode="decimal" /></Box>
        <Box label="Measured in" htmlFor="job-unit"><TextInput id="job-unit" name="unit" maxLength={FIELD.unit} placeholder="lb, gal" /></Box>
        <Box label="Rate" htmlFor="job-rate"><TextInput id="job-rate" name="rate" maxLength={FIELD.rate} placeholder="300 lb an acre" /></Box>
        <Box label="Label or EPA number" htmlFor="job-label"><TextInput id="job-label" name="label_number" maxLength={FIELD.short} /></Box>
        <Box label="Keep animals off until" htmlFor="job-off" hint="From the product label."><TextInput id="job-off" type="date" name="keep_off_until" /></Box>
        <Box label="Don't cut for hay until" htmlFor="job-wait" hint="From the product label."><TextInput id="job-wait" type="date" name="hay_wait_until" /></Box>
        <Box label="Who did it" htmlFor="job-who"><TextInput id="job-who" name="who_did_it" maxLength={FIELD.name} /></Box>
        <Box label="Cost in dollars" htmlFor="job-cost" hint="Goes in Money as an expense."><TextInput id="job-cost" name="cost" inputMode="decimal" /></Box>
      </div>
      <Box label="Notes" htmlFor="job-notes"><TextArea id="job-notes" name="notes" maxLength={FIELD.long} /></Box>
    </ActionForm>
  );
}
