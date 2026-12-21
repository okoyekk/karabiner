import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  KarabinerConfig,
  KarabinerDevice,
  KarabinerProfile,
  KarabinerRules,
  KeyCode,
  SimpleModification,
} from "./types.ts";
import {
  getOrderedMappingEntries,
  isPlainObject,
  isSublayerMapping,
  validateMappingsData,
  type LeafMapping,
  type MappingsConfig,
} from "./mappings-schema.ts";
import {
  app,
  createHyperSubLayers,
  open,
  shell,
  type HyperKeySublayer,
  type LayerCommand,
} from "./utils.ts";

const HOME_TO_PLAY_PAUSE: SimpleModification = {
  from: {
    key_code: "home",
  },
  to: [
    {
      consumer_key_code: "play_or_pause",
    },
  ],
};

const KEYCHRON_K6_DEVICE: KarabinerDevice = {
  disable_built_in_keyboard_if_exists: false,
  fn_function_keys: [],
  identifiers: {
    is_keyboard: true,
    is_pointing_device: false,
    product_id: 591,
    vendor_id: 1452,
  },
  ignore: false,
  manipulate_caps_lock_led: true,
  simple_modifications: [HOME_TO_PLAY_PAUSE],
};

export function mapAction(action: LeafMapping): LayerCommand {
  let command: LayerCommand;

  switch (action.type) {
    case "open":
      command = open(action.value);
      break;
    case "app":
      command = app(action.value);
      break;
    case "shell":
      command = shell`${action.value}`;
      break;
    case "to":
      command = { to: action.value };
      break;
    default: {
      const exhaustive: never = action;
      throw new Error(`Unsupported action: ${JSON.stringify(exhaustive)}`);
    }
  }

  if (action.note && action.note.trim() !== "") {
    return {
      ...command,
      description: action.note.trim(),
    };
  }

  return command;
}

export function getBaseRules(): KarabinerRules[] {
  return [
    // Define the Hyper key itself
    {
      description: "Hyper Key (⌃⌥⇧⌘)",
      manipulators: [
        {
          description: "Caps Lock -> Hyper Key",
          from: {
            key_code: "caps_lock",
            modifiers: {
              optional: ["any"],
            },
          },
          to: [
            {
              set_variable: {
                name: "hyper",
                value: 1,
              },
            },
          ],
          to_after_key_up: [
            {
              set_variable: {
                name: "hyper",
                value: 0,
              },
            },
          ],
          // Retain normal caps_lock functionality when tapped alone
          to_if_alone: [
            {
              key_code: "caps_lock",
              hold_down_milliseconds: 100,
            },
          ],
          type: "basic",
        },
      ],
    },
    {
      description: "Shift + Esc to ~",
      manipulators: [
        {
          from: {
            key_code: "escape",
            modifiers: {
              mandatory: ["shift"],
            },
          },
          to: [
            {
              key_code: "grave_accent_and_tilde",
              modifiers: ["left_shift"],
              repeat: true,
            },
          ],
          type: "basic",
        },
      ],
    },
    {
      description: "Command + Esc to Command + ` (for window switching)",
      manipulators: [
        {
          from: {
            key_code: "escape",
            modifiers: {
              mandatory: ["command"],
            },
          },
          to: [
            {
              key_code: "grave_accent_and_tilde",
              modifiers: ["command"],
            },
          ],
          type: "basic",
        },
      ],
    },
    {
      description:
        "Command + Shift + Esc to Command + ~ (for reverse window switching)",
      manipulators: [
        {
          from: {
            key_code: "escape",
            modifiers: {
              mandatory: ["command", "shift"],
            },
          },
          to: [
            {
              key_code: "grave_accent_and_tilde",
              modifiers: ["command", "shift"],
            },
          ],
          type: "basic",
        },
      ],
    },
  ];
}

export function buildRulesFromMappings(
  mappingsData: MappingsConfig
): KarabinerRules[] {
  validateMappingsData(mappingsData);

  const activeSublayers: {
    [key_code in KeyCode]?: HyperKeySublayer | LayerCommand;
  } = {};

  for (const [key, mapping] of getOrderedMappingEntries(mappingsData)) {
    if (isSublayerMapping(mapping)) {
      const sublayerMap: HyperKeySublayer = {};
      for (const [subKey, subMapping] of Object.entries(mapping.mappings)) {
        sublayerMap[subKey as KeyCode] = mapAction(subMapping);
      }
      activeSublayers[key] = sublayerMap;
    } else {
      activeSublayers[key] = mapAction(mapping);
    }
  }

  return [...getBaseRules(), ...createHyperSubLayers(activeSublayers)];
}

function isMatchingDevice(a: KarabinerDevice, b: KarabinerDevice): boolean {
  return (
    a.identifiers?.vendor_id === b.identifiers?.vendor_id &&
    a.identifiers?.product_id === b.identifiers?.product_id &&
    Boolean(a.identifiers?.is_keyboard) === Boolean(b.identifiers?.is_keyboard)
  );
}

function ensureSimpleModification(
  existingMods: unknown,
  requiredMod: SimpleModification
): SimpleModification[] {
  const mods = Array.isArray(existingMods)
    ? existingMods.filter((m): m is SimpleModification => isPlainObject(m))
    : [];

  let updated = false;
  const merged = mods.map((mod) => {
    if (
      requiredMod.from?.key_code &&
      mod.from?.key_code === requiredMod.from.key_code
    ) {
      updated = true;
      return requiredMod;
    }
    return mod;
  });

  if (!updated) {
    merged.push(requiredMod);
  }

  return merged;
}

function mergeDevices(existingDevices: unknown): KarabinerDevice[] {
  const devices = Array.isArray(existingDevices)
    ? existingDevices.filter((d): d is KarabinerDevice => isPlainObject(d))
    : [];

  let matched = false;
  const merged = devices.map((device) => {
    if (isMatchingDevice(device, KEYCHRON_K6_DEVICE)) {
      matched = true;
      return {
        ...KEYCHRON_K6_DEVICE,
        ...device,
        identifiers: {
          ...KEYCHRON_K6_DEVICE.identifiers,
          ...device.identifiers,
        },
        simple_modifications: ensureSimpleModification(
          device.simple_modifications,
          HOME_TO_PLAY_PAUSE
        ),
      };
    }
    return device;
  });

  if (!matched) {
    merged.push(KEYCHRON_K6_DEVICE);
  }

  return merged;
}

export function buildKarabinerConfig(
  mappingsData: MappingsConfig,
  existingConfig?: unknown
): KarabinerConfig {
  const rules = buildRulesFromMappings(mappingsData);
  const existing = isPlainObject(existingConfig) ? existingConfig : {};

  const existingGlobal = isPlainObject(existing.global) ? existing.global : {};
  const existingProfiles = Array.isArray(existing.profiles)
    ? existing.profiles.filter((p): p is KarabinerProfile => isPlainObject(p))
    : [];

  const existingDefault = existingProfiles.find((p) => p.name === "Default");
  const otherProfiles = existingProfiles.filter((p) => p.name !== "Default");

  const defaultProfile: KarabinerProfile = {
    ...(existingDefault ?? {}),
    name: "Default",
    complex_modifications: {
      ...(existingDefault && isPlainObject(existingDefault.complex_modifications)
        ? existingDefault.complex_modifications
        : {}),
      rules,
    },
    devices: mergeDevices(existingDefault?.devices),
  };

  return {
    ...existing,
    global: {
      ...existingGlobal,
      show_in_menu_bar: false,
    },
    profiles: [defaultProfile, ...otherProfiles],
  };
}

export function writeFileAtomic(targetPath: string, content: string): void {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const tmpPath = path.join(dir, `.${base}.tmp.${process.pid}.${crypto.randomUUID()}`);

  try {
    fs.writeFileSync(tmpPath, content, "utf-8");
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore if temp file was never created
    }
    throw err;
  }
}

export function readExistingKarabinerConfig(
  karabinerPath: string
): unknown | undefined {
  if (!fs.existsSync(karabinerPath)) {
    return undefined;
  }
  const raw = fs.readFileSync(karabinerPath, "utf-8");
  try {
    return JSON.parse(raw);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Existing ${karabinerPath} is invalid JSON: ${message}. Fix or move it before rebuilding.`
    );
  }
}

export function compileKarabinerFiles(options?: {
  mappingsPath?: string;
  karabinerPath?: string;
}): { rulesCount: number; karabinerPath: string } {
  const cwd = path.dirname(fileURLToPath(import.meta.url));
  const mappingsPath = options?.mappingsPath ?? path.join(cwd, "mappings.json");
  const karabinerPath =
    options?.karabinerPath ?? path.join(cwd, "karabiner.json");

  const rawMappings = fs.readFileSync(mappingsPath, "utf-8");
  const mappingsData: unknown = JSON.parse(rawMappings);
  validateMappingsData(mappingsData);

  const existingKarabiner = readExistingKarabinerConfig(karabinerPath);
  const config = buildKarabinerConfig(mappingsData, existingKarabiner);
  writeFileAtomic(karabinerPath, `${JSON.stringify(config, null, 2)}\n`);

  const defaultProfile = config.profiles.find((p) => p.name === "Default");
  return {
    rulesCount: defaultProfile?.complex_modifications.rules.length ?? 0,
    karabinerPath,
  };
}

const isMainModule =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  compileKarabinerFiles();
}
