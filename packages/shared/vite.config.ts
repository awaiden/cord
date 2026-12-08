import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: [
      "src/index.ts",
      "src/gateway.ts",
      "src/permissions.ts",
      "src/schemas.ts",
      "src/id.ts",
      "src/types.ts",
    ],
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
