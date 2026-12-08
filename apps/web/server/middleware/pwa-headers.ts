import { createMiddleware } from "hono/factory";

/**
 * Sets correct MIME types and caching headers for PWA static resources
 * (service worker, manifest, hashed assets, offline page, SPA HTML shell).
 */
export function pwaStaticHeaders() {
  return createMiddleware(async (c, next) => {
    await next();

    const path = c.req.path;
    if (path.startsWith("/api/") || path === "/gateway") return;

    const headers = c.res.headers;

    if (path === "/sw.js") {
      headers.set("Content-Type", "application/javascript; charset=utf-8");
      headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
      headers.set("Service-Worker-Allowed", "/");
      return;
    }

    if (path === "/manifest.webmanifest") {
      headers.set("Content-Type", "application/manifest+json; charset=utf-8");
      headers.set("Cache-Control", "public, max-age=3600");
      return;
    }

    if (path.startsWith("/assets/")) {
      if (c.res.ok) {
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
      }
      return;
    }

    if (path === "/offline.html") {
      headers.set("Cache-Control", "no-cache");
      return;
    }

    const contentType = headers.get("Content-Type") ?? "";
    if (contentType.includes("text/html")) {
      headers.set("Cache-Control", "no-cache");
    }
  });
}
