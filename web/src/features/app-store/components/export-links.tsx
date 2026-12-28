const LINK = "inline-flex min-h-11 items-center underline";

export function ExportLinks({ id }: { id: string }) {
  return (
    <>
      <a href={`/api/apps/made/${id}/export`} download className={LINK}>Download for a spreadsheet</a>
      <a href={`/api/apps/made/${id}/export?format=json`} download className={LINK}>Download for another program</a>
    </>
  );
}
