/** Words ready to compare: small letters, no accents, one space between and around them. */
export const plainWords = (text: string): string =>
  ` ${text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[\u2018\u2019]/g, "'").toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ").trim()} `;
