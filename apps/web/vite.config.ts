import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import build from "@hono/vite-build/bun";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

const SW_VERSION_PLACEHOLDER = "__CORD_BUILD_VERSION__";

function pwaSwVersionPlugin() {
  return {
    name: "cord-pwa-sw-version",
    apply: "build" as const,
    closeBundle() {
      const swPath = resolve(import.meta.dirname, "dist/sw.js");
      if (!existsSync(swPath)) return;
      const source = readFileSync(swPath, "utf8");
      if (!source.includes(SW_VERSION_PLACEHOLDER)) return;
      const stamp = `v-${Date.now().toString(36)}`;
      writeFileSync(swPath, source.replaceAll(SW_VERSION_PLACEHOLDER, stamp));
    },
  };
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        xfwd: true,
      },
      "/gateway": {
        target: "ws://127.0.0.1:3001",
        ws: true,
        changeOrigin: true,
      },
      "/milo": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        xfwd: true,
      },
    },
  },
  test: {
    include: ["server/**/*.test.ts", "src/**/*.test.ts"],
  },
  plugins: lazyPlugins(() => [
    devtools(),
    tailwindcss(),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    viteReact(),
    build({
      entry: "server/index.ts",
    }),
    pwaSwVersionPlugin(),
  ]),
});
