import { PageHeader } from "@core/ui";

export function ExportPage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      <PageHeader title="Audience export" sub="CSV export needs a signed DPA, a single-use token, and canary watermark rows. Phone and email stay locked until consent is logged." />
      <p>Ask the barn owner to issue a signed export token after the DPA is on file.</p>
    </div>
  );
}
