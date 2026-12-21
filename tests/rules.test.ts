import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  orderMappings,
  validateMappingsData,
  type MappingsConfig,
} from "../mappings-schema.ts";
import {
  app,
  createHyperSubLayers,
  escapeShellArg,
  open,
  shell,
} from "../utils.ts";
import {
  buildKarabinerConfig,
  buildRulesFromMappings,
  mapAction,
  readExistingKarabinerConfig,
} from "../rules.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

test("escapeShellArg safely quotes special shell characters", () => {
  assert.equal(escapeShellArg("https://example.com"), "'https://example.com'");
  assert.equal(
    escapeShellArg("https://example.com/search?a=1&b=2;rm -rf /"),
    "'https://example.com/search?a=1&b=2;rm -rf /'"
  );
  assert.equal(escapeShellArg("O'Reilly"), "'O'\\''Reilly'");
});

test("open() quotes URLs so query parameters and ampersands cannot break shell execution", () => {
  const cmd = open("https://example.com/search?q=hello&lang=en");
  assert.deepEqual(cmd.to, [
    { shell_command: "open 'https://example.com/search?q=hello&lang=en'" },
  ]);
});

test("app() quotes app names safely and avoids double .app suffix", () => {
  assert.deepEqual(app("Visual Studio Code").to, [
    { shell_command: "open -a 'Visual Studio Code.app'" },
  ]);
  assert.deepEqual(app("O'Reilly").to, [
    { shell_command: "open -a 'O'\\''Reilly.app'" },
  ]);
  assert.deepEqual(app("Notes.app").to, [
    { shell_command: "open -a 'Notes.app'" },
  ]);
});

test("shell tagged template splits multiline commands and trims empty lines", () => {
  const cmd = shell`
    echo "first"

    echo "second"
  `;
  assert.deepEqual(cmd.to, [
    { shell_command: 'echo "first"' },
    { shell_command: 'echo "second"' },
  ]);
});

test("createHyperSubLayers only includes actual sublayers in allSubLayerVariables", () => {
  const rules = createHyperSubLayers({
    a: {
      s: app("Google Chrome"),
    },
    s: {
      r: open("https://reddit.com"),
    },
    j: {
      to: [{ key_code: "left_arrow" }],
      description: "Move left",
    },
    m: {
      to: [{ key_code: "m", modifiers: ["left_control", "left_command"] }],
    },
  });

  const jRule = rules.find((r) => r.description?.includes("Hyper Key + j"));
  assert.ok(jRule, "Expected rule for direct key j");
  const conditions = jRule.manipulators?.[0]?.conditions ?? [];
  const variableNames = conditions.flatMap((c) =>
    c.type === "variable_if" ? [c.name] : []
  );

  assert.deepEqual(variableNames, [
    "hyper",
    "hyper_sublayer_a",
    "hyper_sublayer_s",
  ]);
  assert.equal(jRule.description, "Hyper Key + j (Move left)");
});

test("mapAction preserves note as manipulator description", () => {
  const cmd = mapAction({
    type: "to",
    value: [{ key_code: "b", modifiers: ["left_control", "left_command"] }],
    note: "Homerow.app click shortcut",
  });
  assert.equal(cmd.description, "Homerow.app click shortcut");
});

test("validateMappingsData accepts the repository mappings.json", () => {
  const raw = fs.readFileSync(path.join(repoRoot, "mappings.json"), "utf-8");
  const parsed: unknown = JSON.parse(raw);
  assert.doesNotThrow(() => validateMappingsData(parsed));
});

test("validateMappingsData rejects malformed and unsafe configurations", () => {
  assert.throws(() => validateMappingsData(null), /JSON object/);
  assert.throws(() => validateMappingsData([]), /JSON object/);

  assert.throws(
    () =>
      validateMappingsData({
        caps_lock: { type: "app", value: "Notes" },
      }),
    /reserved/
  );

  assert.throws(
    () =>
      validateMappingsData({
        a: {
          type: "sublayer",
          mappings: {
            a: { type: "app", value: "Notes" },
          },
        },
      }),
    /reserved to activate/
  );

  assert.throws(
    () =>
      validateMappingsData({
        a: {
          type: "sublayer",
          mappings: {
            b: { type: "sublayer", mappings: {} },
          },
        },
      }),
    /Nested sublayers/
  );

  assert.throws(
    () =>
      validateMappingsData({
        j: { type: "unknown", value: "foo" },
      }),
    /unsupported action type/
  );

  assert.throws(
    () =>
      validateMappingsData({
        spacebar: { type: "open", value: "google.com" },
      }),
    /URL scheme/
  );

  assert.throws(
    () =>
      validateMappingsData({
        j: { type: "to", value: [{ key_code: "not_a_real_key" }] },
      }),
    /not a supported Karabiner key code/
  );
});

test("orderMappings places metadata and priority keys first", () => {
  const ordered = orderMappings({
    m: { type: "app", value: "Spotify" },
    x: { type: "sublayer", mappings: {} },
    _comment: "test",
    spacebar: { type: "open", value: "https://google.com" },
    a: { type: "sublayer", mappings: {} },
  });
  assert.deepEqual(Object.keys(ordered), ["_comment", "spacebar", "a", "x", "m"]);
});

test("buildKarabinerConfig preserves Karabiner-managed fields, other profiles, and other devices", () => {
  const mappings: MappingsConfig = {
    a: {
      type: "sublayer",
      mappings: {
        t: { type: "app", value: "iTerm" },
      },
    },
    j: {
      type: "to",
      value: [{ key_code: "left_arrow" }],
      note: "Left arrow",
    },
  };

  const existing = {
    global: {
      check_for_updates_on_startup: true,
      show_in_menu_bar: true,
    },
    profiles: [
      {
        name: "Default",
        selected: true,
        virtual_hid_keyboard: { keyboard_type_v2: "ansi" },
        complex_modifications: {
          parameters: { "basic.to_if_alone_timeout_milliseconds": 500 },
          rules: [],
        },
        devices: [
          {
            identifiers: { is_keyboard: true, vendor_id: 9999, product_id: 1234 },
            ignore: true,
          },
          {
            identifiers: { is_keyboard: true, vendor_id: 1452, product_id: 591 },
            ignore: true,
            fn_function_keys: [{ from: { key_code: "f1" }, to: [{ key_code: "f1" }] }],
            simple_modifications: [
              { from: { key_code: "right_option" }, to: [{ key_code: "right_command" }] },
            ],
          },
        ],
      },
      {
        name: "Gaming",
        complex_modifications: { rules: [] },
      },
    ],
  };

  const config = buildKarabinerConfig(mappings, existing);

  assert.equal(config.global.show_in_menu_bar, false);
  assert.equal(config.global.check_for_updates_on_startup, true);
  assert.equal(config.profiles.length, 2);
  assert.equal(config.profiles[1].name, "Gaming");

  const defaultProfile = config.profiles[0];
  assert.equal(defaultProfile.selected, true);
  assert.deepEqual(defaultProfile.virtual_hid_keyboard, {
    keyboard_type_v2: "ansi",
  });
  assert.deepEqual(defaultProfile.complex_modifications.parameters, {
    "basic.to_if_alone_timeout_milliseconds": 500,
  });
  assert.equal(defaultProfile.devices?.length, 2);
  assert.equal(defaultProfile.devices?.[0].identifiers.vendor_id, 9999);
  const k6 = defaultProfile.devices?.[1];
  assert.equal(k6?.ignore, true);
  assert.equal(k6?.fn_function_keys?.length, 1);
  assert.equal(k6?.simple_modifications?.length, 2);
  assert.equal(k6?.simple_modifications?.[0].from.key_code, "right_option");
  assert.equal(
    k6?.simple_modifications?.[1].to[0].consumer_key_code,
    "play_or_pause"
  );

  const builtRules = buildRulesFromMappings(mappings);
  assert.equal(defaultProfile.complex_modifications.rules.length, builtRules.length);
});

test("readExistingKarabinerConfig throws on invalid JSON instead of silently wiping config", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "karabiner-bad-json-"));
  const badPath = path.join(dir, "karabiner.json");
  try {
    assert.equal(readExistingKarabinerConfig(path.join(dir, "missing.json")), undefined);
    fs.writeFileSync(badPath, "{ not valid json");
    assert.throws(() => readExistingKarabinerConfig(badPath), /invalid JSON/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const karabinerCli =
  "/Library/Application Support/org.pqrs/Karabiner-Elements/bin/karabiner_cli";

test(
  "generated rules pass karabiner_cli --lint-complex-modifications",
  { skip: !fs.existsSync(karabinerCli) },
  () => {
    const raw = fs.readFileSync(path.join(repoRoot, "mappings.json"), "utf-8");
    const rules = buildRulesFromMappings(JSON.parse(raw) as MappingsConfig);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "karabiner-lint-"));
    const packPath = path.join(dir, "rules.json");
    try {
      fs.writeFileSync(packPath, JSON.stringify({ title: "Test", rules }));
      const output = execFileSync(
        karabinerCli,
        ["--lint-complex-modifications", packPath],
        { encoding: "utf8" }
      );
      assert.match(output, /: ok\s*$/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
);
