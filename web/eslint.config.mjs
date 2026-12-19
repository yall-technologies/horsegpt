import next from "eslint-config-next";
import { architecture } from "./eslint/architecture.mjs";

const config = [
  ...next,
  ...architecture,
  { ignores: [".next/**", "node_modules/**", "playwright-report/**", "test-results/**"] },
];
export default config;
