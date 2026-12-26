import { defineConfig, globalIgnores } from "eslint/config";
import ts from "typescript-eslint";
import solid from "eslint-plugin-solid/configs/typescript";

export default defineConfig([
  globalIgnores(["dist/**", "lab/**", ".visual/**", "build/**", "android/**", "ios/**"]),
  {
    files: ["{app,client,components,lib,store,server/src}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "**/__tests__/**"],
    rules: {
      "no-restricted-syntax": ["error",
        { selector: "FunctionDeclaration[async=true] > Identifier.id:not([name=/Async$/]), MethodDefinition:has(> FunctionExpression[async=true]) > Identifier.key:not([name=/Async$/]), VariableDeclarator:has(> ArrowFunctionExpression[async=true]) > Identifier.id:not([name=/Async$/])", message: "Добавьте суффикс Async." },
        { selector: "FunctionDeclaration > Identifier.params:not([name=/^_/]), MethodDefinition > FunctionExpression > Identifier.params:not([name=/^_/]), VariableDeclarator > ArrowFunctionExpression > Identifier.params:not([name=/^_/])", message: "Имя параметра должно начинаться с _." },
        { selector: "PropertyDefinition[accessibility=private] > Identifier.key:not([name=/^p_/])", message: "Используйте префикс p_ для приватного поля." }
      ]
    }
  },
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
