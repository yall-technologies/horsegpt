import type { Paper } from "../shape";

/** A horse's registration certificate, from any registry. */
export const registration: Paper = {
  id: "registration", name: "a horse's registration certificate from a breed registry",
  title: /certificate of registration|registration certificate|registration papers?/,
  titleWords: /certificate|registration|papers?|official|\b(?:of|the|horse|breed|registry|association)\b/g,
  notPaper: /application for|transfer report|coggins|infectious an(?:a)?emia/,
  otherLabels: /^(?:reg\b|sire|dam|owner|breeder|markings|state|date issued|issued|height|microchip|registry)\b/,
  fields: [
    { key: "name", type: "text", ask: "the horse's registered name", label: /^(?:registered name|name of horse|horse(?:'s)? name|horse|name)\b/, notLabel: /owner|breeder|sire|dam/ },
    { key: "number", type: "text", ask: "the registration number", label: /^(?:registration|reg\.?|certificate)\s*(?:number|no\.?|num\.?|#)/ },
    { key: "foaled", type: "date", ask: "the date the horse was foaled (born)", label: /foal|birth|\bborn\b|\bdob\b/, notLabel: /issue|transfer/ },
    { key: "sex", type: "choice", ask: "the horse's sex", label: /^sex\b/, choices: [{ value: "stallion", word: /stallion|\bcolt\b/, shown: "Stallion" }, { value: "mare", word: /\bmare\b|filly/, shown: "Mare" }, { value: "gelding", word: /gelding/, shown: "Gelding" }] },
    { key: "color", type: "text", ask: "the horse's color", label: /^colou?r\b/ },
  ],
};
