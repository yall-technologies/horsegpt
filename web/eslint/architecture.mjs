// HorseGPT code law (Dec 18, 2026). Do not weaken: no rule here may be turned off, raised or skipped
// without Kinnon's yes by name. Inline eslint-disable comments are ignored (noInlineConfig).
import { LINE_LAW_EXEMPT } from "./exemptions.mjs";
import { oneExport } from "./one-export.mjs";

const CODE = ["**/*.{ts,tsx,js,jsx,mjs,cjs}"];
const TS = ["**/*.{ts,tsx}"]; // the @typescript-eslint plugin comes from eslint-config-next for these

export const architecture = [
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" } },
  {
    files: CODE,
    ignores: LINE_LAW_EXEMPT,
    rules: { "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }] },
  },
  {
    files: TS,
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-ignore": true, "ts-nocheck": true, "ts-expect-error": true, "ts-check": false }],
    },
  },
  {
    files: CODE,
    rules: {
      "no-restricted-syntax": ["error", {
        selector: "MemberExpression[object.name=/^(test|it|describe|suite)$/][property.name=/^(skip|only|fixme|todo)$/]",
        message: "Skipped or focused tests are not allowed to pass checks.",
      }],
    },
  },
  {
    files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error",
        { selector: "Literal[value=/gradient\\(/]", message: "Quiet Barn uses solid fills, not gradient()." },
        { selector: "TemplateElement[value.raw=/gradient\\(/]", message: "Quiet Barn uses solid fills, not gradient()." },
        { selector: "Literal[value=/[\\u{1F300}-\\u{1FAFF}]/u]", message: "Unicode emojis are not allowed in app UI." },
      ],
    },
  },
  {
    files: ["src/features/*/actions/**/*.{ts,tsx}", "src/features/*/services/**/*.{ts,tsx}"],
    plugins: { horsegpt: { rules: { "one-export": oneExport } } },
    rules: { "horsegpt/one-export": "error" },
  },
];
