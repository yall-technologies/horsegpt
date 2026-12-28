export const telHref = (phone: string): string => `tel:${phone.replace(/[^0-9+]/g, "")}`;
export const mapHref = (place: string): string => `https://maps.google.com/?q=${encodeURIComponent(place)}`;
