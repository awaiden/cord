import { defineConfig } from "vite-plus";

export default defineConfig({
  defaultPackage: {
    dev: "./apps/web",
    build: "./apps/web",
    preview: "./apps/web",
    pack: "./packages/bot-sdk",
  },
  staged: {
    "*": "vp check --fix",
  },
  fmt: {},
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  test: {
    projects: [
      "packages/shared",
      "packages/emails",
      "packages/bot-sdk",
      "packages/milo",
      "packages/aegis",
      "packages/chrono",
      "packages/jinx",
      "packages/lyra",
      "apps/web",
    ],
  },
});
