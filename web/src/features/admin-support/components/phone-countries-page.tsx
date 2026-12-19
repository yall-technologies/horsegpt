import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { Section } from "@/components/admin/bits";
import { listPhoneCountries } from "../services/list-phone-countries";
import { PhoneCountryForm } from "./phone-country-form";

export const phoneCountriesMetadata: Metadata = { title: "Phone countries" };

/** Admin Phone countries: which countries sign-up texts codes to. Turn one off at once if texts are being abused. */
export async function PhoneCountriesPage() {
  const { rows, error } = await listPhoneCountries();
  return (
    <>
      <PageHeader title="Phone countries" sub="Sign-up and sign-in only text codes to countries that are on. The United States always stays on. Every change goes in the audit log." />
      {error && <p role="alert" className="error-box">{error}</p>}
      {rows.map((r) => (
        <Section key={r.code} id={`country-${r.code}`} title={`${r.name} +${r.dial}${r.enabled ? "" : " (off)"}`}>
          <div className="rounded-[12px] border border-line p-4"><PhoneCountryForm row={r} /></div>
        </Section>
      ))}
      {!error && (
        <Section id="country-new" title="Add a country">
          <div className="rounded-[12px] border border-line p-4"><PhoneCountryForm row={null} /></div>
        </Section>
      )}
    </>
  );
}
