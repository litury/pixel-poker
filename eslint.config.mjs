import { defineConfig, globalIgnores } from "eslint/config";
import ts from "typescript-eslint";
import solid from "eslint-plugin-solid/configs/typescript";

export default defineConfig([
  globalIgnores(["dist/**", "lab/**", ".visual/**", "build/**"]),
  {
    files: ["**/*.{ts,tsx,mts}"],
    extends: [ts.configs.recommended],
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "no-restricted-imports": ["error", {
        patterns: [{regex: "^(?:@/|(?:\\.\\.?/)+).+/parts/", message: "Используйте публичный интерфейс модуля."}]
      }]
    }
  },
  {
    ...solid,
    files: ["**/*.tsx"],
    rules: {
      ...solid.rules,
      "solid/reactivity": ["warn", { customReactiveFunctions: ["watch"] }]
    }
  }
]);
