import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: ["src/index.ts"],
    dts: true,
    format: ["esm", "cjs"],
    fixedExtension: true,
    sourcemap: true,
    clean: true,
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
