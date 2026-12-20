import Link from "next/link";
import { Button } from "@core/ui";
import { claimAfterOtp } from "../actions/claim-after-otp";

export async function ClaimHorsesPage() {
  return (
    <section className="mx-auto grid max-w-lg gap-4 px-4 py-10">
      <h1>Claim Your Horses & Barn</h1>
      <p>We match public records to your phone, name and handle. One tap starts the claim. You can skip and do this later.</p>
      <p><Link className="tap-link" href="/claim/open">Open a claim link</Link></p>
      <form action={claimAfterOtp}>
        <Button type="submit" variant="primary">Claim Your Horses & Barn</Button>
      </form>
    </section>
  );
}
