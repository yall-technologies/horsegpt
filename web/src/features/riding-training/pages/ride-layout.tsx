import { RideNav } from "../components/ride/ride-nav";
import { loadRideRules } from "../data/load-rules";
import { ridePagesOn } from "../domain/ride-pages";

export async function RideLayout({ children }: { children: React.ReactNode }) {
  const { on } = await loadRideRules();
  return (
    <>
      <RideNav tabs={ridePagesOn(on).filter((p) => p.tab).map(({ href, label }) => ({ href, label }))} />
      {children}
    </>
  );
}
