import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import { describe, expect, it } from "vite-plus/test";
import { pwaStaticHeaders } from "./pwa-headers";

function createApp() {
  return new Hono()
    .use("*", pwaStaticHeaders())
    .get("/sw.js", (c) => c.body("self.addEventListener('fetch', () => {});"))
    .get("/manifest.webmanifest", (c) => c.body("{}"))
    .get("/assets/:file", (c) => c.body("console.log('asset');"))
    .get("/offline.html", (c) => c.html("<p>offline</p>"))
    .get("/api/health", (c) => c.json({ ok: true }))
    .get("*", (c) => c.html("<!doctype html><div id=app></div>"));
}

describe("pwaStaticHeaders middleware", () => {
  const app = createApp();

  it("serves /sw.js as uncached JavaScript with root scope allowed", async () => {
    const res = await app.request("/sw.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/javascript");
    expect(res.headers.get("Cache-Control")).toBe("no-cache, no-store, must-revalidate");
    expect(res.headers.get("Service-Worker-Allowed")).toBe("/");
  });

  it("serves the manifest with the manifest MIME type and short cache", async () => {
    const res = await app.request("/manifest.webmanifest");
    expect(res.headers.get("Content-Type")).toContain("application/manifest+json");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
  });

  it("marks hashed build assets as immutable", async () => {
    const res = await app.request("/assets/app-abc123.js");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  });

  it("revalidates the offline page and SPA HTML routes", async () => {
    const offline = await app.request("/offline.html");
    expect(offline.headers.get("Cache-Control")).toBe("no-cache");

    const spa = await app.request("/channels/@me");
    expect(spa.headers.get("Cache-Control")).toBe("no-cache");
  });

  it("leaves API responses untouched", async () => {
    const res = await app.request("/api/health");
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("Cache-Control")).toBeNull();
  });
});

describe("PWA public files", () => {
  const publicDir = resolve(import.meta.dirname, "../../public");

  it("has a valid installable web app manifest", () => {
    const manifest = JSON.parse(readFileSync(resolve(publicDir, "manifest.webmanifest"), "utf8")) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      display?: string;
      icons?: Array<{ src: string; sizes: string; purpose?: string }>;
    };

    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBe("Cord");
    expect(manifest.start_url).toBeTruthy();
    expect(manifest.display).toBe("standalone");

    const icons = manifest.icons ?? [];
    expect(icons.some((i) => i.sizes === "192x192" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
  });

  it("has a service worker that bypasses API and gateway traffic", () => {
    const sw = readFileSync(resolve(publicDir, "sw.js"), "utf8");
    expect(sw).toContain('url.pathname.startsWith("/api/")');
    expect(sw).toContain('url.pathname === "/gateway"');
    expect(sw).toContain("/offline.html");
  });
});
