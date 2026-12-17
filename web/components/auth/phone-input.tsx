"use client";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/lib/auth/phone";

// Country picker (US first, +1) and the number box. The server turns what's typed into E.164.
export function PhoneInput({ id = "phone", label = "Cell number", hint, defaultPhone, defaultCountry = DEFAULT_COUNTRY, invalid, autoFocus }:
  { id?: string; label?: string; hint?: string; defaultPhone?: string; defaultCountry?: string; invalid?: boolean; autoFocus?: boolean }) {
  const big = "input min-h-14 text-[17px] md:min-h-12 md:text-base";
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="flex gap-2">
        <label htmlFor={`${id}-country`} className="sr-only">Country</label>
        <select id={`${id}-country`} name="country" defaultValue={defaultCountry} className={`${big} w-[7.5rem] shrink-0 pr-2`} autoComplete="tel-country-code">
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.code} +{c.dial}</option>)}
        </select>
        <input id={id} name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required autoFocus={autoFocus}
          placeholder="512 555 0123" defaultValue={defaultPhone} aria-invalid={invalid || undefined} aria-describedby={`${id}-hint`}
          className={`${big} min-w-0 flex-1`} />
      </div>
      <span className="hint" id={`${id}-hint`}>{hint ?? "We'll text you a 6-digit code. Message and data rates may apply."}</span>
    </div>
  );
}
