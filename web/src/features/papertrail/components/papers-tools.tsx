import { Card } from "@core/ui";

export function PapersTools() {
  return (
    <div className="grid gap-3">
      <Card>Report formats Equi-Stat, AQHA, NBHA and WPRA live in the format table and can be edited by an admin.</Card>
      <Card>Clean PDFs parse as plain text. Scans and photos fall back to AI. Every field keeps page, box and quote.</Card>
      <Card>Second Checker asks a one-tap question when two papers disagree on foal date or sire.</Card>
      <Card>Photos and videos lose EXIF and GPS on the server, then get a WebP thumb and a signed link.</Card>
      <Card>CSV import matches columns. Whole-farm export writes the same columns back out.</Card>
    </div>
  );
}
