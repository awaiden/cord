import { spawn } from "node:child_process";

const serverProc = spawn("bun", ["--watch", "server/dev.ts"], {
  stdio: "inherit",
  env: process.env,
});

const clientProc = spawn("vp", ["dev"], {
  stdio: "inherit",
  env: process.env,
});

function shutdown() {
  serverProc.kill();
  clientProc.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

serverProc.on("exit", shutdown);
clientProc.on("exit", shutdown);
