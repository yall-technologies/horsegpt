import "server-only";
import { readRows, save } from "@features/travel-hauling/server";

export type WeatherPlace = { id: string; label: string; lat: number; lng: number };
export const weatherPlaces = () => readRows<WeatherPlace>("weatherPlaces", (sb) => sb.from("weather_places").select("id,label,lat,lng").order("label"));
export const addWeatherPlace = (p: Omit<WeatherPlace, "id">) => save("addWeatherPlace", (sb) => sb.from("weather_places").insert(p).select("id"));
export const dropWeatherPlace = (id: string) => save("dropWeatherPlace", (sb) => sb.from("weather_places").delete().eq("id", id).select("id"));
