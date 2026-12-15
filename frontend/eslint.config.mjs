import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      // The browser must never see server secrets: only NEXT_PUBLIC_* (plus the
      // proxy target and NODE_ENV for server code) may be read from process.env.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.object.name='process'][object.property.name='env'][property.name=/^(?!(NEXT_PUBLIC_|BACKEND_INTERNAL_URL$|NODE_ENV$))/]",
          message:
            "Only NEXT_PUBLIC_* variables may be read in frontend code. Secrets live in the backend.",
        },
      ],
      // Database, storage and server auth code belong to the backend only.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "pg", message: "Database access belongs to the backend." },
            {
              name: "better-auth",
              message: "Use better-auth/react or the REST API.",
            },
          ],
          patterns: [
            {
              group: ["drizzle-orm", "drizzle-orm/*", "@aws-sdk/*"],
              message: "Server-side library: use the backend API.",
            },
            {
              group: [
                "better-auth/adapters/*",
                "better-auth/api",
                "better-auth/next-js",
              ],
              message: "Server-side auth code belongs to the backend.",
            },
          ],
        },
      ],
    },
  },
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
