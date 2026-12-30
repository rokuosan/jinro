import preset from "@cloudflare/oxlint-config/vite-plus";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  fmt: {
    useTabs: false,
    semi: true,
  },
  lint: {
    extends: [preset],
    env: preset.env,
    ignorePatterns: [...(preset.ignorePatterns ?? []), "dist/**", ".cloudflare/**"],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    overrides: [
      {
        files: ["cloudflare.config.ts"],
        rules: { "import/no-namespace": "off" },
      },
      {
        files: ["src/**/*.ts", "src/**/*.tsx", "test/**/*.ts"],
        rules: {
          "import/no-namespace": "off",
        },
      },
      {
        files: ["src/worker/**/*.ts"],
        rules: {
          "no-console": ["error", { allow: ["warn", "error"] }],
        },
      },
      {
        files: ["src/client/**/*.{ts,tsx}"],
        rules: {
          "no-console": ["error", { allow: ["warn", "error"] }],
        },
      },
    ],
  },
});
