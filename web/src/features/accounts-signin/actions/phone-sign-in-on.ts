"use server";
import { getSwitches } from "@core/switches/get-switches";

export async function phoneSignInOn(): Promise<boolean> {
  return (await getSwitches()).phoneSignIn;
}
