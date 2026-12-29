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
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Site lint must not walk vendored or separately packaged trees.
    // A new site file still fails the rules below.
    "vendor/**",
    "cli/**",
    "ring/**",
    "ring-worker/**",
    "video-demo/**",
    "keepwarm/**",
    "packages/**",
  ]),
  {
    // Pre-existing pages. New files still fail these rules.
    files: [
      "src/app/dashboard/page.tsx",
      "src/app/demo/DemoTabs.tsx",
      "src/app/fund/page.tsx",
      "src/app/ops/page.tsx",
      "src/app/pay/WalletPayDemo.tsx",
      "src/components/site.tsx",
    ],
    rules: {
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);

export default eslintConfig;
