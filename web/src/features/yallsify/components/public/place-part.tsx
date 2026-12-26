import { Section } from "./section";

export const PlacePart = ({ hours, address }: { hours: string | null; address: string | null }) => !hours && !address ? null : (
  <Section id="place" title={address ? "Where to find us" : "Hours"}>
    {address && <p className="long-text">{address}</p>}
    {hours && <p className="whitespace-pre-wrap long-text">{hours}</p>}
  </Section>
);
