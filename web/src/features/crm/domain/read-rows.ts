import { readCells } from "./read-cells.ts";

/** One row as crm_import reads it. */
export type ImportRow = { name: string; phone: string; email: string; tag: string; about: string };
type Field = "name" | "first" | "last" | "phone" | "email" | "tag" | "about";

// Headings are compared with everything but letters taken out, so "E-mail" and "Phone 1 - Value" match.
const HEADINGS: Record<Field, string[]> = {
  name: ["name", "fullname", "contact", "contactname", "customer", "customername", "client", "clientname"],
  first: ["firstname", "first", "fname", "givenname"],
  last: ["lastname", "last", "lname", "surname", "familyname"],
  phone: ["phone", "phonenumber", "phonevalue", "cell", "cellphone", "cellnumber", "mobile", "mobilephone", "mobilenumber", "telephone", "tel", "homephone", "workphone"],
  email: ["email", "emailaddress", "emailvalue", "mail"],
  tag: ["tag", "tags", "group", "groups", "category", "label", "labels"],
  about: ["note", "notes", "comment", "comments", "about", "memo", "details"],
};
const NO_HEADING: (Field | null)[] = ["name", "phone", "email", "tag", "about"];

const fieldOf = (heading: string): Field | null => {
  const key = heading.toLowerCase().replace(/[^a-z]/g, "");
  return (Object.keys(HEADINGS) as Field[]).find((f) => HEADINGS[f].includes(key)) ?? null;
};

export function readRows(text: string): ImportRow[] {
  const cells = readCells(text), first = cells[0];
  if (!first) return [];
  const heads = first.map(fieldOf), headed = heads.some((h) => h === "name" || h === "first" || h === "phone" || h === "email");
  const columns = headed ? heads : NO_HEADING;
  return cells.slice(headed ? 1 : 0).map((row) => {
    const of = (field: Field) => row.find((v, i) => v && columns[i] === field) ?? "";
    const name = of("name") || [of("first"), of("last")].filter(Boolean).join(" ");
    return { name, phone: of("phone"), email: of("email"), tag: (of("tag").split(/[,;]/)[0] ?? "").trim(), about: of("about") };
  });
}
