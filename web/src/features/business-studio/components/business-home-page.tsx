import { DoorRow, Rows } from "@core/desk/bits";

/** Every tool for somebody who runs a horse business, club or practice, in one list. */
export const BusinessHomePage = () => (
  <section aria-labelledby="tools-h" className="mb-8 grid gap-3">
    <h2 id="tools-h" className="text-[19px]">Tools you can use today</h2>
    <Rows label="Tools for your business">
      <DoorRow href="/business/studio" icon="gauge" title="Owner Studio" words="Your page's numbers, offers, questions and signs to print" />
      <DoorRow href="/crm" icon="profiles" title="Contact list" words="Followers who shared, customers you add, notes and follow-ups" />
      <DoorRow href="/pro" icon="calendar" title="ProDesk" words="For farriers, vets, dentists and body workers: your day, your horses and visit records" />
      <DoorRow href="/clubs" icon="ribbon" title="ClubBarn" words="For 4-H, FFA, Pony Club and riding clubs: riders, meetings, dues, record books and camps" />
      <DoorRow href="/sites" icon="globe" title="Your own website" words="A public page with your horses, offers and a contact form" />
    </Rows>
  </section>
);
