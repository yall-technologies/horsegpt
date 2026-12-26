import { Icon } from "@core/ui";

export function TripMapLink({ query, about }: { query: string; about?: string }) {
  return (
    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1.5 font-semibold">
      <Icon name="pin" size={18} />Show on map{about && <span className="sr-only">: {about}</span>}<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
