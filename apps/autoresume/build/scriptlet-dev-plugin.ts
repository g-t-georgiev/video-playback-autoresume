import { readFile, unwatchFile, watchFile } from "node:fs";
import { resolve } from "node:path";
import { build, type Plugin, type ViteDevServer } from "vite-plus";
import { SCRIPTLET_FILE, scriptletLib } from "./targets";

/** Where `vp build --mode scriptlet` writes the scriptlet (see `vite.config.ts`). */
export const DIST_SCRIPTLET = `dist/scriptlet/${SCRIPTLET_FILE}`;

export interface ScriptletDevServerOptions {
  /**
   * Serve the built file from `dist/` instead of bundling in memory, reloading
   * pages whenever it is rewritten. Used by `bun run demo:watch`, where
   * `vp build --mode scriptlet --watch` keeps that file up to date.
   */
  fromDist?: boolean;
}

/**
 * Serves the scriptlet IIFE at `/user-video-autoresume.js` during `vp dev`, so
 * the demo page loads the exact bundle shape that ships to Brave (a classic
 * script, not an ES module). By default the bundle is rebuilt in memory on
 * demand after any change under `src/`, and open pages are reloaded.
 */
export function scriptletDevServer({ fromDist = false }: ScriptletDevServerOptions = {}): Plugin {
  return {
    name: "scriptlet-dev-server",
    apply: "serve",
    configureServer(server) {
      if (fromDist) {
        serveFromDist(server);
      } else {
        serveInMemory(server);
      }
    },
  };
}

function serveInMemory(server: ViteDevServer): void {
  let bundle: Promise<string> | null = null;

  server.watcher.on("all", (_event, file) => {
    if (!/[\\/]src[\\/]/.test(file) || file.endsWith(".test.ts")) return;

    bundle = null;
    server.ws.send({ type: "full-reload" });
  });

  server.middlewares.use(`/${SCRIPTLET_FILE}`, (_req, res, next) => {
    bundle ??= buildScriptlet();
    bundle.then(
      (code) => {
        res.setHeader("Content-Type", "text/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(code);
      },
      (error: unknown) => {
        bundle = null;
        next(error);
      },
    );
  });
}

function serveFromDist(server: ViteDevServer): void {
  const file = resolve(server.config.root, DIST_SCRIPTLET);

  // Polling copes with the file being deleted and recreated by each rebuild,
  // which a plain `fs.watch` handle would lose track of.
  const onChange = (current: { mtimeMs: number }) => {
    if (current.mtimeMs > 0) server.ws.send({ type: "full-reload" });
  };
  watchFile(file, { interval: 250 }, onChange);
  server.httpServer?.once("close", () => unwatchFile(file, onChange));

  server.middlewares.use(`/${SCRIPTLET_FILE}`, (_req, res) => {
    readFile(file, (error, code) => {
      res.setHeader("Cache-Control", "no-store");

      if (error) {
        // The watcher hasn't finished its first build yet; the page reloads once it has.
        res.statusCode = 503;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(`${DIST_SCRIPTLET} isn't built yet.`);
        return;
      }

      res.setHeader("Content-Type", "text/javascript; charset=utf-8");
      res.end(code);
    });
  });
}

async function buildScriptlet(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "warn",
    publicDir: false,
    build: { write: false, minify: false, target: "es2022", lib: scriptletLib },
  });

  for (const output of Array.isArray(result) ? result : [result]) {
    if (!("output" in output)) continue;

    const chunk = output.output.find((item) => item.type === "chunk");
    if (chunk?.type === "chunk") return chunk.code;
  }

  throw new Error("Scriptlet build produced no JavaScript chunk.");
}
