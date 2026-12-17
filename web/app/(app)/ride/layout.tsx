import { RideNav } from "@/components/ride/ride-nav";

export default function RideLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RideNav />
      {children}
    </>
  );
}
