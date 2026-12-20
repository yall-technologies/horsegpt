"use server";

export const phoneSignInOn = async () => process.env.PHONE_SIGNIN !== "0";
