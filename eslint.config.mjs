import tsParser from "@typescript-eslint/parser";
import { defineConfig } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  {
    ignores: ["build/**", "main.js", "node_modules/**"],
  },
  ...obsidianmd.configs.recommended,
  {
    // The production graph check in esbuild.config.mjs prohibits static
    // imports of this desktop-only subgraph from any shared entry point.
    files: ["src/video/videoEncoder.ts", "src/video/videoOutputPath.ts", "src/video/vaultOutput.ts"],
    rules: { "obsidianmd/no-nodejs-modules": ["error", { isDesktopOnly: true }] },
  },
  {
    files: ["src/**/*.ts", "studies/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: "./tsconfig.json",
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "obsidianmd/prefer-active-doc": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unused-vars": "error",
      "no-useless-escape": "error",
      // Keep official findings visible without making intentional diagnostic
      // logging a release blocker.
      "obsidianmd/rule-custom-message": "warn",
    },
  },
  {
    files: ["src/tests/**/*.ts", "src/share/studio*.ts", "src/share/device.ts", "src/share/frame.ts", "src/share/web.ts", "src/share/document.ts"],
    rules: {
      // Browser-only Studio and Browser/CDP and Node harnesses use their own globals and
      // console output; these are not Obsidian plugin runtime paths.
      "no-restricted-globals": "off",
      "obsidianmd/no-global-this": "off",
      "obsidianmd/prefer-active-doc": "off",
      "obsidianmd/prefer-create-el": "off",
      "obsidianmd/prefer-window-timers": "off",
      "obsidianmd/rule-custom-message": "off",
    },
  },
]);
