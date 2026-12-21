import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import {
  createKarabinerServer,
  listInstalledApps,
  resolveStaticPath,
} from "../server.js";

function createTempFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "karabiner-test-"));
  const publicDir = path.join(dir, "gui");
  const appsDir = path.join(dir, "apps");
  fs.mkdirSync(publicDir);
  fs.mkdirSync(appsDir);
  fs.mkdirSync(path.join(appsDir, "Obsidian.app"));
  fs.mkdirSync(path.join(appsDir, "Visual Studio Code.app"));
  fs.mkdirSync(path.join(appsDir, ".HiddenHelper.app"));

  fs.writeFileSync(path.join(publicDir, "index.html"), "<h1>OK</h1>");
  fs.writeFileSync(path.join(publicDir, "app.js"), "console.log('ok');");

  const mappingsPath = path.join(dir, "mappings.json");
  const karabinerPath = path.join(dir, "karabiner.json");

  const initialMappings = {
    _comment: "test fixture",
    a: {
      type: "sublayer",
      mappings: {
        t: { type: "app", value: "iTerm" },
      },
    },
  };
  fs.writeFileSync(mappingsPath, `${JSON.stringify(initialMappings, null, 2)}\n`);
  fs.writeFileSync(
    karabinerPath,
    JSON.stringify({
      global: { show_in_menu_bar: false },
      profiles: [
        {
          name: "Default",
          virtual_hid_keyboard: { keyboard_type_v2: "ansi" },
          complex_modifications: { rules: [] },
        },
      ],
    })
  );

  return { dir, publicDir, appsDir, mappingsPath, karabinerPath };
}

test("resolveStaticPath blocks directory traversal and null bytes", () => {
  const root = "/tmp/karabiner-gui";
  assert.equal(resolveStaticPath(root, "/"), path.resolve(root, "index.html"));
  assert.equal(
    resolveStaticPath(root, "/app.js?v=123"),
    path.resolve(root, "app.js")
  );
  assert.equal(resolveStaticPath(root, "/../karabiner.json"), null);
  assert.equal(resolveStaticPath(root, "/%2e%2e/karabiner.json"), null);
  assert.equal(resolveStaticPath(root, "/app.js%00.png"), null);
});

test("listInstalledApps returns sorted non-hidden .app names", () => {
  const { dir, appsDir } = createTempFixture();
  try {
    const apps = listInstalledApps([appsDir]);
    assert.deepEqual(apps, ["Obsidian", "Visual Studio Code"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("HTTP server enforces security checks and compiles mappings atomically", async () => {
  const fixture = createTempFixture();
  const server = createKarabinerServer({
    publicDir: fixture.publicDir,
    mappingsPath: fixture.mappingsPath,
    karabinerPath: fixture.karabinerPath,
    appDirs: [fixture.appsDir],
    silent: true,
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Static asset with query string works
    const staticRes = await fetch(`${baseUrl}/app.js?v=1`);
    assert.equal(staticRes.status, 200);
    assert.match(await staticRes.text(), /console\.log/);

    // 2. Path traversal is blocked (using raw http.request so URL isn't pre-normalized)
    const traversalStatus = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port,
          method: "GET",
          path: "/%2e%2e/mappings.json",
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        }
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(traversalStatus, 403);

    // 3. Schema and Apps endpoints
    const schemaRes = await fetch(`${baseUrl}/api/schema`);
    assert.equal(schemaRes.status, 200);
    const schema = (await schemaRes.json()) as { validKeyCodes: string[] };
    assert.ok(schema.validKeyCodes.includes("comma"));

    const appsRes = await fetch(`${baseUrl}/api/apps`);
    assert.equal(appsRes.status, 200);
    const appsBody = (await appsRes.json()) as { apps: string[] };
    assert.deepEqual(appsBody.apps, ["Obsidian", "Visual Studio Code"]);

    // 4. Rejects non-JSON Content-Type (CSRF defense)
    const wrongTypeRes = await fetch(`${baseUrl}/api/mappings`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({}),
    });
    assert.equal(wrongTypeRes.status, 415);

    // 5. Rejects cross-origin Origin header
    const badOriginRes = await fetch(`${baseUrl}/api/mappings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      body: JSON.stringify({}),
    });
    assert.equal(badOriginRes.status, 403);

    // 6. Rejects invalid mappings without corrupting mappings.json on disk
    const beforeContent = fs.readFileSync(fixture.mappingsPath, "utf8");
    const invalidRes = await fetch(`${baseUrl}/api/mappings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        a: {
          type: "sublayer",
          mappings: {
            a: { type: "app", value: "Notes" },
          },
        },
      }),
    });
    assert.equal(invalidRes.status, 400);
    assert.equal(fs.readFileSync(fixture.mappingsPath, "utf8"), beforeContent);

    // 7. Accepts valid mappings, writes mappings.json, and compiles karabiner.json preserving virtual_hid_keyboard
    const validPayload = {
      j: {
        type: "to",
        value: [{ key_code: "left_arrow" }],
        note: "Move left",
      },
      spacebar: {
        type: "open",
        value: "https://example.com/search?a=1&b=2",
      },
      a: {
        type: "sublayer",
        label: "Apps",
        mappings: {
          e: { type: "app", value: "Obsidian" },
        },
      },
    };

    const okRes = await fetch(`${baseUrl}/api/mappings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: baseUrl,
      },
      body: JSON.stringify(validPayload),
    });
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as { success: boolean; rulesCount: number };
    assert.equal(okJson.success, true);
    assert.ok(okJson.rulesCount > 0);

    const savedMappings = JSON.parse(
      fs.readFileSync(fixture.mappingsPath, "utf8")
    ) as Record<string, unknown>;
    assert.deepEqual(Object.keys(savedMappings), ["spacebar", "a", "j"]);

    const compiled = JSON.parse(
      fs.readFileSync(fixture.karabinerPath, "utf8")
    ) as {
      profiles: Array<{
        virtual_hid_keyboard?: { keyboard_type_v2?: string };
        complex_modifications: { rules: Array<{ description?: string }> };
      }>;
    };
    assert.deepEqual(compiled.profiles[0].virtual_hid_keyboard, {
      keyboard_type_v2: "ansi",
    });
    assert.ok(
      compiled.profiles[0].complex_modifications.rules.some(
        (r) => r.description === "Hyper Key + j (Move left)"
      )
    );
    // 8. Rejects oversized bodies with 413
    const hugeBody = JSON.stringify({ _comment: "x".repeat(1024 * 1024 + 32) });
    const hugeRes = await fetch(`${baseUrl}/api/mappings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: hugeBody,
    });
    assert.equal(hugeRes.status, 413);

    // 9. Refuses to overwrite mappings.json if existing karabiner.json is invalid JSON
    const savedBeforeCorrupt = fs.readFileSync(fixture.mappingsPath, "utf8");
    fs.writeFileSync(fixture.karabinerPath, "{ broken");
    const corruptRes = await fetch(`${baseUrl}/api/mappings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({ j: { type: "to", value: [{ key_code: "down_arrow" }] } }),
    });
    assert.equal(corruptRes.status, 500);
    assert.equal(
      fs.readFileSync(fixture.mappingsPath, "utf8"),
      savedBeforeCorrupt
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(fixture.dir, { recursive: true, force: true });
  }
});
