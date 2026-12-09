import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: ["src/index.ts", "src/cli.ts", "src/commands/*.ts", "src/events/*.ts"],
    dts: true,
    format: ["esm"],
    fixedExtension: true,
    sourcemap: true,
    clean: true,
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
