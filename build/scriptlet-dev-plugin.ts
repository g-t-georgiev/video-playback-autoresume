import { build, type Plugin } from "vite-plus";
import { SCRIPTLET_FILE, scriptletLib } from "./targets";

/**
 * Serves the scriptlet IIFE at `/user-video-autoresume.js` during `vp dev`, so
 * the demo page loads the exact bundle shape that ships to Brave (a classic
 * script, not an ES module). The bundle is rebuilt on demand after any change
 * under `src/`, and open pages are reloaded.
 */
export function scriptletDevServer(): Plugin {
  let bundle: Promise<string> | null = null;

  return {
    name: "scriptlet-dev-server",
    apply: "serve",
    configureServer(server) {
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
    },
  };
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
