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

const env = loadRootEnv();
const apiPort = env.API_PORT ?? "3001";
const procs: ChildProcess[] = [];

function startProcess(cmd: string, args: string[], cwd: string, extraEnv?: Record<string, string>) {
  const proc = spawn(cmd, args, {
    cwd,
    stdio: "inherit",
    env: { ...env, ...extraEnv },
  });
  procs.push(proc);
  return proc;
}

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

const webDir = resolve(rootDir, "apps/web");
const cordbotDir = resolve(rootDir, "packages/cordbot");

const apiProc = startProcess("bun", ["--watch", "server/dev.ts"], webDir);
const clientProc = startProcess("vp", ["dev"], webDir);

apiProc.on("exit", (code) => shutdown(code ?? 0));
clientProc.on("exit", (code) => shutdown(code ?? 0));

if (env.CORDBOT_DISABLED !== "true") {
  startProcess("bun", ["--watch", "src/cli.ts"], cordbotDir, {
    CORD_API_URL: env.CORD_API_URL || `http://127.0.0.1:${apiPort}`,
  });
}
