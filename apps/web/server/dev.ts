import app, { websocket } from "./index";

const port = Number(process.env.API_PORT ?? 3001);

interface BunRuntime {
  serve: (opts: {
    port: number;
    hostname: string;
    fetch: typeof app.fetch;
    websocket: unknown;
  }) => { port: number };
}

const bunRuntime = (globalThis as unknown as { Bun: BunRuntime }).Bun;
const server = bunRuntime.serve({
  port,
  hostname: "127.0.0.1",
  fetch: app.fetch,
  websocket,
});

console.log(`[API + Gateway] Listening on http://127.0.0.1:${server.port}`);
