import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "data/**",
    "test-results/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // 由 npm run mcp:bundle 生成，不检查打包产物
    "public/banxuexing-mcp.mjs",
  ]),
]);

export default eslintConfig;
