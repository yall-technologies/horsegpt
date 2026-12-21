import { ControlsPage, controlsMetadata } from "@features/admin-studio/server";
export const metadata = controlsMetadata;
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return <ControlsPage q={q} />;
}
