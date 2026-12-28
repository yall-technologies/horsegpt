import { ActionForm } from "@/components/breeding/action-form";
import { signCertificate } from "../actions/sign-certificate";
import type { Certificate } from "../domain/papers-types";
import type { SignBlock } from "../domain/sign-block-words";
import { ParentSigns } from "./papers-parent-signs";
import { SignFields } from "./papers-sign-fields";
import { SignedLine } from "./papers-signed-line";

/** The breeder's certificate: signed by the stallion's side, read and printed by both. */
export function CertificatePart({ id, side, cert, blockers, tz, block }: { id: string; side: "mare" | "stallion"; cert: Certificate | null; blockers: string[] | null; tz: string; block: SignBlock | null }) {
  return (
    <section id="certificate" aria-labelledby="cert-h" className="grid gap-3 border-t border-line pt-4">
      <h2 id="cert-h">Breeder&apos;s certificate</h2>
      {cert ? (
        <>
          <p>The stallion&apos;s side certifies the breeding above.</p>
          <SignedLine who="Signed for the stallion" name={cert.typed_name} at={cert.signed_at} tz={tz} />
        </>
      ) : (
        <>
          <p>Not signed yet.{side === "mare" ? " The stallion's side signs it, and you'll be told." : ""}</p>
          {blockers && blockers.length > 0 && <ul className="list-disc pl-5">{blockers.map((x) => <li key={x}>{x}</li>)}</ul>}
          {side === "stallion" && blockers?.length === 0 && (
            <div data-noprint>
              {block ? <ParentSigns why={block} /> : (
                <ActionForm action={signCertificate} submit="Sign the certificate" hidden={{ booking: id }}>
                  <SignFields uid="cert" />
                </ActionForm>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
