import { spawn } from "node:child_process";

const processes = [
  spawn("node", ["server/index.js"], {
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "development", PORT: process.env.PORT || "4000" }
  }),
  spawn("node", ["node_modules/vite/bin/vite.js", "--config", "vite.config.js", "--host", "127.0.0.1"], {
    stdio: "inherit"
  })
];

function shutdown(code = 0) {
  for (const child of processes) {
    if (!child.killed) child.kill();
  }
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

for (const child of processes) {
  child.on("exit", (code) => {
    if (code && code !== 0) shutdown(code);
  });
}
