import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // CLI command switches must not fall through into another command.
      // Intentional fallthrough needs a `falls through` comment.
      "no-fallthrough": ["error", { commentPattern: "falls through" }],
    },
  },
  // Pre-existing page rules stay warnings on the files that already violate them.
  // A new file still fails these rules.
  {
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
  {
    files: ["src/app/dashboard/page.tsx", "src/app/proptech/page.tsx"],
    rules: {
      "@next/next/no-html-link-for-pages": "warn",
    },
  },
  {
    files: ["src/app/protocols/page.tsx"],
    rules: {
      "react/no-unescaped-entities": "warn",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "vendor/**",
    "video-demo/**",
    "ring/**",
    "ring-worker/**",
    "cli/dist/**",
    "packages/**",
  ]),
]);

export default eslintConfig;
