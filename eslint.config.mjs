import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { audPriceRule } from "./eslint/aud-price.mjs";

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
    // Third-party and separately typechecked packages. Do not lint them from the site config.
    "vendor/**",
    "video-demo/**",
    "cli/**",
    "ring/**",
    "ring-worker/**",
  ]),
  // These files already violate rules that would change the page if "fixed" here.
  // Do not add another file. Fix the effect, the link, or the apostrophe instead.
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
    files: ["src/app/dashboard/page.tsx"],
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
  {
    files: [
      "src/app/api/**/*.ts",
      "src/app/layout.tsx",
      "src/lib/openapi.ts",
      "src/lib/company-data.ts",
      "src/lib/checkify.ts",
      "src/lib/rides.ts",
      "src/lib/domains.ts",
      "src/lib/doma.ts",
      "src/lib/prices.ts",
      "src/lib/plates.ts",
    ],
    plugins: {
      milypay: {
        rules: {
          "aud-price": audPriceRule,
        },
      },
    },
    rules: {
      "milypay/aud-price": "error",
    },
  },
]);

export default eslintConfig;
