import { cleanResult } from "../../../domain/coggins-scan";
import type { Paper } from "../shape";

const END = /expir|valid|good (?:until|thru|through)|vence|vigen/;
/** A Coggins test: the lab's report of a test for Equine Infectious Anemia. */
export const coggins: Paper = {
  id: "coggins", name: "the lab report of a Coggins test, also called Equine Infectious Anemia or EIA, in any language",
  title: /coggins|\beia(?=test|lab|\b)|infectious an(?:a)?emia|anemia infecciosa/,
  titleWords: /coggins|\beia(?=test|lab|\b)|equine|equina|infectious|infecciosa|an(?:a)?emia|laboratory|laboratorio|\blab\b|test(?:ing)?\b|report|reporte|informe|certificate|certificado|official|oficial|\bform\b|prueba|\b(?:de|la|for|of|vs)\b/g,
  notPaper: /veterinary inspection|health certificate|vaccinat|vacunaci|inspeccion veterinaria|certificado (?:de salud|zoosanitario)/,
  otherLabels: /^(?:accession|case|lab|laboratory|laboratorio|horse|caballo|name|owner|vet|veterinarian|veterinario|signed|method|metodo|test type|report|issued|date\W*$|fecha\W*$|remarks|notes|breed|color|sex|age)\b/,
  fields: [
    { key: "test_date", type: "date", ask: "the date the blood was drawn or the sample was taken", label: /drawn|draw\b|collect|\bbled\b|\bbleed|blood|sampl|specimen|muestra|toma|extrac/, alone: /drawn|\bdraw\b|collect|\bbled\b|\bbleed|\bsampled\b|specimen (?:date|taken|collected)|(?:date|day|fecha).*(?:specimen|sampl|blood|taken|muestra|toma|extrac)|(?:sampl\w*|blood|taken|muestra|toma|extrac\w*) (?:date|taken|on)\b/, notLabel: new RegExp(`${END.source}|report|receiv|issue|print|birth|foal|\\bdob\\b|previous|prior|\\blast\\b|informe|recib|recep|emisi|nacim|anterior|complet|finish`) },
    { key: "good_until", type: "date", ask: "the date this test expires or is valid until", label: END, optional: true },
    { key: "result", type: "choice", ask: "every word in the box or line for the test result", label: /^(?:(?!(?:if|any|when|no|all|the|these|not|neg\w*|pos\w*|date|see)\b)[a-z().]+ ){0,3}(?:results?|resultados?|interpretation|interpretacion|findings?|outcome)\b(?: of (?:[a-z()]+ ){0,3}test| de la prueba)?/, notLabel: /report|date|fecha/,
      choices: [{ value: "negative", word: /^\W*neg/, shown: "Negative" }, { value: "positive", word: /^\W*pos/, shown: "Positive" }], means: cleanResult, notWhile: { value: "negative", unsettles: /\b(?:no|non|not|un)\b|pos|react|prelim|pend|inconc|susp|retest|repeat|resubmit|doubt|unsuit|invalid|weak|trace|[?*+]/, alsoSays: "positive", onlyTalk: /\b(?:if|any|all|when)\s+(?:\w+\s+){0,2}(?:positive|reactive)\b|\b(?:positive|reactive)\s+(?:horses?|animals?|equids?|results?|tests?|samples?)\s+(?:must|will|should|shall|may|need)\b/ } },
  ],
};
