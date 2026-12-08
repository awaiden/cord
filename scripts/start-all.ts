import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const rootDir = resolve(import.meta.dirname, "..");

function loadRootEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const envPath = resolve(rootDir, ".env");
  if (!existsSync(envPath)) return env;

  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (env[key] === undefined) {
      env[key] = val;
    }
  }
  return env;
}

async function waitForHealth(baseUrl: string, timeoutMs = 20_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return true;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const env = loadRootEnv();
const port = env.PORT ?? "3000";
const apiUrl = env.CORD_API_URL ?? `http://127.0.0.1:${port}`;
const procs: ChildProcess[] = [];

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const proc of procs) {
    if (!proc.killed) {
      proc.kill("SIGTERM");
    }
  }
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

const webProc = spawn("bun", ["run", "dist/index.js"], {
  cwd: resolve(rootDir, "apps/web"),
  stdio: "inherit",
  env: { ...env, PORT: port },
});
procs.push(webProc);
webProc.on("exit", (code) => shutdown(code ?? 0));

if (env.CORDBOT_DISABLED !== "true") {
  const ready = await waitForHealth(apiUrl);
  if (ready && !shuttingDown) {
    const botProc = spawn("bun", ["run", "dist/cli.mjs"], {
      cwd: resolve(rootDir, "packages/cordbot"),
      stdio: "inherit",
      env: { ...env, CORD_API_URL: apiUrl },
    });
    procs.push(botProc);
  }
}
