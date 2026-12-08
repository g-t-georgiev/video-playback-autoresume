/**
 * `bun run demo:watch`: runs two processes side by side until either exits or
 * Ctrl+C is pressed:
 *
 * - `vp build --mode scriptlet --watch` rewrites dist/scriptlet/ on every change;
 * - `vp dev` serves the demo page with that file (DEMO_SCRIPTLET=dist) and
 *   reloads it after each rebuild.
 *
 * So the demo always runs the exact file to paste into Brave. Extra arguments
 * go to `vp dev`, e.g. `bun run demo:watch --port 5199`.
 */
import { spawn, type ChildProcess } from "node:child_process";

const children: ChildProcess[] = [];
let stopping = false;

function start(name: string, args: string[], env: Record<string, string> = {}): void {
  // `bun run` puts node_modules/.bin on PATH, so `vp` resolves on every platform.
  const child = spawn("vp", args, {
    env: { ...process.env, ...env },
    stdio: "inherit",
  });

  child.on("exit", (code, signal) => {
    if (stopping) return;

    // Ctrl+C reaches the children too, and they may exit before this process
    // hears about it: that's a normal stop (130 = SIGINT, 143 = SIGTERM).
    if (signal || code === 130 || code === 143) {
      stop(0);
      return;
    }

    console.error(`\n[demo:watch] ${name} exited with code ${code ?? "null"}; stopping.`);
    stop(code || 1);
  });

  children.push(child);
}

function stop(code = 0): void {
  if (stopping) return;
  stopping = true;

  const running = children.filter((child) => child.exitCode === null);
  if (running.length === 0) process.exit(code);

  let left = running.length;
  for (const child of running) {
    child.once("exit", () => {
      if (--left === 0) process.exit(code);
    });
    child.kill();
  }
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

start("scriptlet watcher", ["build", "--mode", "scriptlet", "--watch"]);
start("dev server", ["dev", "--open", "/demo/", ...process.argv.slice(2)], {
  DEMO_SCRIPTLET: "dist",
});
