import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/astronomy/**/*.{ts,tsx}", "lib/sky-planner/**/*.{ts,tsx}", "lib/backfocus/**/*.{ts,tsx}", "lib/power-check/**/*.{ts,tsx}", "lib/store/**/*.{ts,tsx}", "lib/suggest/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/data/catalog/*", "**/data/catalog/*", "@/lib/commerce/*", "**/lib/commerce/*", "**/lib/commerce/providers/*"],
              message:
                "UI code may only import from '@/lib/commerce' (not catalog JSON or commerce internals).",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    ".wrangler/**",
    "next-env.d.ts",
    "_reference/**",
  ]),
]);

export default eslintConfig;
