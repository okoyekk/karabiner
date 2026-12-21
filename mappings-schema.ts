import type { To } from "./types.ts";

export const METADATA_KEYS = ["_comment"] as const;
export const PRIORITY_MAPPING_KEYS = ["spacebar", "a", "s", "x"] as const;
export const RESERVED_BASE_KEYS = ["caps_lock"] as const;

export const DEFAULT_SUBLAYER_LABELS: Record<
  string,
  { title: string; shortName: string }
> = {
  a: { title: "App Shortcuts", shortName: "Apps" },
  s: { title: "Site Shortcuts", shortName: "Sites" },
  x: { title: "Shell Commands", shortName: "Shell" },
};

export const VALID_KEY_CODES = [
  // Modifiers
  "caps_lock", "left_control", "left_shift", "left_option", "left_command",
  "right_control", "right_shift", "right_option", "right_command", "fn",
  // Control & whitespace
  "escape", "tab", "spacebar", "return_or_enter", "delete_or_backspace", "delete_forward",
  // Punctuation
  "grave_accent_and_tilde", "hyphen", "equal_sign", "open_bracket", "close_bracket",
  "backslash", "semicolon", "quote", "comma", "period", "slash",
  // Navigation
  "up_arrow", "down_arrow", "left_arrow", "right_arrow",
  "home", "end", "page_up", "page_down",
  // Letters
  "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m",
  "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z",
  // Numbers
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9",
  // Function keys
  "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10",
  "f11", "f12", "f13", "f14", "f15", "f16", "f17", "f18", "f19", "f20",
  // Media
  "play_or_pause", "volume_increment", "volume_decrement", "mute",
  "display_brightness_increment", "display_brightness_decrement",
] as const;

export type KeyCode = (typeof VALID_KEY_CODES)[number];

export const VALID_MODIFIER_KEYS = [
  "caps_lock", "left_command", "left_control", "left_option", "left_shift",
  "right_command", "right_control", "right_option", "right_shift", "fn",
  "command", "control", "option", "shift", "any",
] as const;

export type ModifiersKeys = (typeof VALID_MODIFIER_KEYS)[number];

export const VALID_ACTION_TYPES = ["app", "open", "shell", "to"] as const;
export type ActionType = (typeof VALID_ACTION_TYPES)[number];

export const URL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

export interface AppMapping {
  type: "app";
  value: string;
  note?: string;
}

export interface OpenMapping {
  type: "open";
  value: string;
  note?: string;
}

export interface ShellMapping {
  type: "shell";
  value: string;
  note?: string;
}

export interface ToMapping {
  type: "to";
  value: To[];
  note?: string;
}

export type LeafMapping = AppMapping | OpenMapping | ShellMapping | ToMapping;

export interface SublayerMapping {
  type: "sublayer";
  label?: string;
  mappings: Record<string, LeafMapping>;
}

export type TopLevelMappingValue = LeafMapping | SublayerMapping;

export type MappingsConfig = {
  _comment?: string;
  [key: string]: string | TopLevelMappingValue | undefined;
};

const VALID_KEY_CODE_SET = new Set<string>(VALID_KEY_CODES);
const VALID_MODIFIER_SET = new Set<string>(VALID_MODIFIER_KEYS);
const RESERVED_BASE_KEY_SET = new Set<string>(RESERVED_BASE_KEYS);
const METADATA_KEY_SET = new Set<string>(METADATA_KEYS);

const TO_ACTION_TARGET_FIELDS = [
  "key_code",
  "consumer_key_code",
  "shell_command",
  "set_variable",
  "mouse_key",
  "pointing_button",
  "software_function",
] as const;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isMetadataKey(key: string): boolean {
  return METADATA_KEY_SET.has(key);
}

export function isValidKeyCode(key: string): key is KeyCode {
  return VALID_KEY_CODE_SET.has(key);
}

export function isReservedBaseKey(key: string): boolean {
  return RESERVED_BASE_KEY_SET.has(key);
}

export function isSublayerMapping(value: unknown): value is SublayerMapping {
  return isPlainObject(value) && value.type === "sublayer";
}

function validateLeafMapping(value: unknown, context: string): void {
  if (!isPlainObject(value)) {
    throw new Error(`${context} must be an object.`);
  }

  if (value.note !== undefined && typeof value.note !== "string") {
    throw new Error(`${context}.note must be a string.`);
  }

  switch (value.type) {
    case "app":
    case "shell": {
      if (typeof value.value !== "string" || value.value.trim() === "") {
        throw new Error(`${context} (${value.type}) must have a non-empty string value.`);
      }
      return;
    }
    case "open": {
      if (typeof value.value !== "string" || value.value.trim() === "") {
        throw new Error(`${context} (open) must have a non-empty string value.`);
      }
      if (!URL_SCHEME_RE.test(value.value.trim())) {
        throw new Error(
          `${context} (open) must include a URL scheme such as "https://".`
        );
      }
      return;
    }
    case "to": {
      if (!Array.isArray(value.value) || value.value.length === 0) {
        throw new Error(`${context} (to) must have a non-empty array value.`);
      }
      value.value.forEach((step, index) => {
        const stepContext = `${context}.value[${index}]`;
        if (!isPlainObject(step)) {
          throw new Error(`${stepContext} must be an object.`);
        }
        const hasTarget = TO_ACTION_TARGET_FIELDS.some(
          (field) => step[field] !== undefined
        );
        if (!hasTarget) {
          throw new Error(
            `${stepContext} must specify at least one action field (e.g. "key_code").`
          );
        }
        if (step.key_code !== undefined) {
          if (typeof step.key_code !== "string" || !isValidKeyCode(step.key_code)) {
            throw new Error(
              `${stepContext}.key_code "${String(step.key_code)}" is not a supported Karabiner key code.`
            );
          }
        }
        if (step.modifiers !== undefined) {
          if (!Array.isArray(step.modifiers)) {
            throw new Error(`${stepContext}.modifiers must be an array.`);
          }
          for (const mod of step.modifiers) {
            if (typeof mod !== "string" || !VALID_MODIFIER_SET.has(mod)) {
              throw new Error(
                `${stepContext}.modifiers contains unsupported modifier "${String(mod)}".`
              );
            }
          }
        }
      });
      return;
    }
    default:
      throw new Error(
        `${context} has unsupported action type "${String(value.type)}".`
      );
  }
}

export function validateMappingsData(
  data: unknown
): asserts data is MappingsConfig {
  if (!isPlainObject(data)) {
    throw new Error("Mappings root must be a JSON object.");
  }

  for (const [key, value] of Object.entries(data)) {
    if (isMetadataKey(key)) {
      if (typeof value !== "string") {
        throw new Error(`Metadata key "${key}" must be a string.`);
      }
      continue;
    }

    if (!isValidKeyCode(key)) {
      throw new Error(`Unsupported top-level key code "${key}".`);
    }

    if (isReservedBaseKey(key)) {
      throw new Error(
        `Key "${key}" is reserved for the Hyper Key trigger and cannot be mapped.`
      );
    }

    if (!isPlainObject(value)) {
      throw new Error(`Mapping for "${key}" must be an object.`);
    }

    if (value.type === "sublayer") {
      if (value.label !== undefined && typeof value.label !== "string") {
        throw new Error(`Sublayer "${key}" label must be a string.`);
      }
      if (!isPlainObject(value.mappings)) {
        throw new Error(`Sublayer "${key}" must contain a "mappings" object.`);
      }
      for (const [subKey, subMapping] of Object.entries(value.mappings)) {
        if (subKey === key) {
          throw new Error(
            `Sublayer "${key}" cannot define a shortcut on "${key}" because that key is reserved to activate the sublayer.`
          );
        }
        if (isReservedBaseKey(subKey)) {
          throw new Error(
            `Sublayer "${key}" cannot map reserved key "${subKey}".`
          );
        }
        if (!isValidKeyCode(subKey)) {
          throw new Error(
            `Sublayer "${key}" contains unsupported key code "${subKey}".`
          );
        }
        if (isPlainObject(subMapping) && subMapping.type === "sublayer") {
          throw new Error(
            `Nested sublayers are not supported ("${key}" -> "${subKey}").`
          );
        }
        validateLeafMapping(subMapping, `Sublayer "${key}" -> "${subKey}"`);
      }
    } else {
      validateLeafMapping(value, `Mapping "${key}"`);
    }
  }
}

export function orderMappings<T extends Record<string, unknown>>(mappings: T): T {
  const ordered: Record<string, unknown> = {};

  for (const key of METADATA_KEYS) {
    if (key in mappings) {
      ordered[key] = mappings[key];
    }
  }

  for (const key of PRIORITY_MAPPING_KEYS) {
    if (key in mappings) {
      ordered[key] = mappings[key];
    }
  }

  for (const [key, value] of Object.entries(mappings)) {
    if (!(key in ordered)) {
      ordered[key] = value;
    }
  }

  return ordered as T;
}

export function getOrderedMappingEntries(
  mappings: MappingsConfig
): [KeyCode, TopLevelMappingValue][] {
  const ordered = orderMappings(mappings);
  const entries: [KeyCode, TopLevelMappingValue][] = [];

  for (const [key, value] of Object.entries(ordered)) {
    if (isMetadataKey(key) || value === undefined || typeof value === "string") {
      continue;
    }
    entries.push([key as KeyCode, value]);
  }

  return entries;
}

export function getClientSchema() {
  return {
    metadataKeys: [...METADATA_KEYS],
    priorityMappingKeys: [...PRIORITY_MAPPING_KEYS],
    reservedBaseKeys: [...RESERVED_BASE_KEYS],
    defaultSublayerLabels: DEFAULT_SUBLAYER_LABELS,
    validKeyCodes: [...VALID_KEY_CODES],
    validModifierKeys: [...VALID_MODIFIER_KEYS],
    validActionTypes: [...VALID_ACTION_TYPES],
  };
}
