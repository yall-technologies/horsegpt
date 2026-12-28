import { ProFrame, type ProQuery } from "./pro-frame";
import { SetupForm } from "./setup-form";

export async function SetupPage({ searchParams }: ProQuery) {
  const query = await searchParams;
  return (
    <ProFrame asked={query.page} tab="setup" title="Set-up" sub="Your work, where you start, and your usual timing." path="/pro/setup">
      {async ({ page, desk }) => <SetupForm page={page.id} desk={desk} />}
    </ProFrame>
  );
}
