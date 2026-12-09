import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  server: {
    proxy: {
      "/api": "http://127.0.0.1:3002",
      "/login": "http://127.0.0.1:3002",
      "/invite": "http://127.0.0.1:3002",
      "/callback": "http://127.0.0.1:3002",
      "/logout": "http://127.0.0.1:3002",
    },
  },
  plugins: lazyPlugins(() => [tailwindcss(), viteReact()]),
});
