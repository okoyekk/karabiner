import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getClientSchema,
  orderMappings,
  validateMappingsData,
} from "./mappings-schema.ts";
import {
  buildKarabinerConfig,
  readExistingKarabinerConfig,
  writeFileAtomic,
} from "./rules.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_HOST = process.env.HOST || "127.0.0.1";
const DEFAULT_PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const DEFAULT_APP_DIRS = [
  "/Applications",
  "/System/Applications",
  "/System/Applications/Utilities",
  path.join(os.homedir(), "Applications"),
];

export function listInstalledApps(appDirs = DEFAULT_APP_DIRS) {
  const apps = new Set();

  const scanDir = (dirPath, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      if (entry.name.endsWith(".app")) {
        apps.add(entry.name.slice(0, -4));
      } else if (depth > 0 && entry.isDirectory()) {
        scanDir(path.join(dirPath, entry.name), depth - 1);
      }
    }
  };

  for (const dir of appDirs) {
    scanDir(dir, 1);
  }

  return [...apps].sort((a, b) => a.localeCompare(b));
}

export function resolveStaticPath(publicDir, reqUrl) {
  const rawPath = String(reqUrl || "/").split("?")[0].split("#")[0];

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return null;
  }

  if (decodedPath.includes("\0") || decodedPath.includes("\\")) {
    return null;
  }

  if (decodedPath.split("/").some((segment) => segment === "..")) {
    return null;
  }

  const relativePath =
    decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  const resolvedRoot = path.resolve(publicDir);
  const resolvedTarget = path.resolve(resolvedRoot, relativePath);

  if (
    resolvedTarget !== resolvedRoot &&
    !resolvedTarget.startsWith(resolvedRoot + path.sep)
  ) {
    return null;
  }

  return resolvedTarget;
}

function isLoopbackHostHeader(hostHeader) {
  if (!hostHeader) return true;
  try {
    return LOOPBACK_HOSTNAMES.has(new URL(`http://${hostHeader}`).hostname);
  } catch {
    return false;
  }
}

function isAllowedOrigin(req) {
  if (!isLoopbackHostHeader(req.headers.host)) {
    return false;
  }

  const origin = req.headers.origin;
  if (!origin) {
    return true;
  }

  try {
    const parsedOrigin = new URL(origin);
    if (!LOOPBACK_HOSTNAMES.has(parsedOrigin.hostname)) {
      return false;
    }
    if (req.headers.host) {
      const parsedHost = new URL(`http://${req.headers.host}`);
      if (parsedOrigin.port !== parsedHost.port) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(payload));
}

async function readRequestBody(req, maxBytes = MAX_BODY_BYTES) {
  let size = 0;
  const chunks = [];

  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      req.resume();
      const err = new Error("Request payload too large");
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString("utf8");
}

export function createKarabinerServer(options = {}) {
  const publicDir = options.publicDir || path.join(__dirname, "gui");
  const mappingsPath = options.mappingsPath || path.join(__dirname, "mappings.json");
  const karabinerPath = options.karabinerPath || path.join(__dirname, "karabiner.json");
  const appDirs = options.appDirs || DEFAULT_APP_DIRS;
  const silent = Boolean(options.silent);

  const log = (...args) => {
    if (!silent) console.log(...args);
  };
  const logError = (...args) => {
    if (!silent) console.error(...args);
  };

  let writeQueue = Promise.resolve();
  const enqueueWrite = (task) => {
    const run = writeQueue.then(task, task);
    writeQueue = run.catch(() => {});
    return run;
  };

  return http.createServer(async (req, res) => {
    const method = req.method || "GET";
    let pathname = "/";
    try {
      pathname = new URL(req.url || "/", "http://127.0.0.1").pathname;
    } catch {
      sendJson(res, 400, { error: "Malformed request URL" });
      return;
    }

    log(`${method} ${pathname}`);

    if (!isLoopbackHostHeader(req.headers.host)) {
      sendJson(res, 403, { error: "Forbidden host" });
      return;
    }

    if (pathname === "/api/schema" && method === "GET") {
      sendJson(res, 200, getClientSchema());
      return;
    }

    if (pathname === "/api/apps" && method === "GET") {
      sendJson(res, 200, { apps: listInstalledApps(appDirs) });
      return;
    }

    if (pathname === "/api/mappings" && method === "GET") {
      try {
        const data = await fsp.readFile(mappingsPath, "utf8");
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        res.end(data);
      } catch {
        sendJson(res, 500, { error: "Failed to read mappings.json" });
      }
      return;
    }

    if (pathname === "/api/mappings" && method === "POST") {
      if (!isAllowedOrigin(req)) {
        sendJson(res, 403, { error: "Forbidden origin" });
        return;
      }

      const contentType = String(req.headers["content-type"] || "").toLowerCase();
      if (!contentType.startsWith("application/json")) {
        sendJson(res, 415, { error: "Content-Type must be application/json" });
        return;
      }

      let body;
      try {
        body = await readRequestBody(req);
      } catch (err) {
        const status = err && err.statusCode ? err.statusCode : 400;
        sendJson(res, status, { error: err.message || "Failed to read request body" });
        return;
      }

      let rawParsed;
      try {
        rawParsed = JSON.parse(body);
      } catch {
        sendJson(res, 400, { error: "Invalid JSON" });
        return;
      }

      try {
        validateMappingsData(rawParsed);
      } catch (validationErr) {
        sendJson(res, 400, {
          error: "Invalid mappings configuration",
          details: validationErr.message,
        });
        return;
      }

      const ordered = orderMappings(rawParsed);
      const mappingsJson = `${JSON.stringify(ordered, null, 2)}\n`;

      try {
        const rulesCount = await enqueueWrite(async () => {
          // Build in memory before touching either file so bad state never writes partial output
          const existingKarabiner = readExistingKarabinerConfig(karabinerPath);
          const compiledConfig = buildKarabinerConfig(ordered, existingKarabiner);
          const karabinerJson = `${JSON.stringify(compiledConfig, null, 2)}\n`;

          const previousMappings = fs.existsSync(mappingsPath)
            ? fs.readFileSync(mappingsPath, "utf8")
            : null;

          writeFileAtomic(mappingsPath, mappingsJson);
          try {
            writeFileAtomic(karabinerPath, karabinerJson);
          } catch (writeErr) {
            if (previousMappings !== null) {
              try {
                writeFileAtomic(mappingsPath, previousMappings);
              } catch (rollbackErr) {
                logError("Failed to roll back mappings.json:", rollbackErr);
              }
            }
            throw writeErr;
          }

          const defaultProfile = compiledConfig.profiles.find((p) => p.name === "Default");
          log("Saved mappings.json and rebuilt karabiner.json");
          return defaultProfile?.complex_modifications.rules.length ?? 0;
        });

        sendJson(res, 200, { success: true, rulesCount });
      } catch (buildErr) {
        logError("Build failed:", buildErr);
        sendJson(res, 500, {
          error: "Failed to build karabiner.json",
          details: buildErr.message || String(buildErr),
        });
      }
      return;
    }

    if (pathname.startsWith("/api/")) {
      sendJson(res, 404, { error: "Not found" });
      return;
    }

    if (method !== "GET" && method !== "HEAD") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    const filePath = resolveStaticPath(publicDir, req.url);
    if (!filePath) {
      res.writeHead(403, {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      });
      res.end("403 Forbidden");
      return;
    }

    try {
      const content = await fsp.readFile(filePath);
      const extname = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[extname] || "application/octet-stream",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(method === "HEAD" ? undefined : content);
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "EISDIR" || err.code === "ENOTDIR")) {
        res.writeHead(404, {
          "Content-Type": "text/html; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
        });
        res.end("<h1>404 Not Found</h1>");
        return;
      }
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Server error: ${err?.code || "unknown"}`);
    }
  });
}

const isMainModule =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  const server = createKarabinerServer();
  server.listen(DEFAULT_PORT, DEFAULT_HOST, () => {
    console.log(`Karabiner UI: http://${DEFAULT_HOST}:${DEFAULT_PORT}`);
  });
}
