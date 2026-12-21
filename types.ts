import type { KeyCode, ModifiersKeys } from "./mappings-schema.ts";

export type { KeyCode, ModifiersKeys };

export interface KarabinerRules {
  description?: string;
  manipulators?: Manipulator[];
}

export interface Manipulator {
  description?: string;
  type: "basic";
  from: From;
  to?: To[];
  to_after_key_up?: To[];
  to_if_alone?: To[];
  parameters?: Parameters;
  conditions?: Conditions[];
}

export interface Parameters {
  "basic.simultaneous_threshold_milliseconds"?: number;
}

export type Conditions =
  | FrontMostApplicationCondition
  | DeviceCondition
  | KeyboardTypeCondition
  | InputSourceCondition
  | VariableCondition
  | EventChangedCondition;

export type FrontMostApplicationCondition = {
  type: "frontmost_application_if" | "frontmost_application_unless";
  bundle_identifiers?: string[];
  file_paths?: string[];
  description?: string;
};

export type DeviceCondition = {
  type:
    | "device_if"
    | "device_unless"
    | "device_exists_if"
    | "device_exists_unless";
  identifiers: Identifiers;
  description?: string;
};

export interface Identifiers {
  vendor_id?: number;
  product_id?: number;
  location_id?: number;
  is_keyboard?: boolean;
  is_pointing_device?: boolean;
  is_touch_bar?: boolean;
  is_built_in_keyboard?: boolean;
}

export type KeyboardTypeCondition = {
  type: "keyboard_type_if" | "keyboard_type_unless";
  keyboard_types: string[];
  description?: string;
};

export type InputSourceCondition = {
  type: "input_source_if" | "input_source_unless";
  input_sources: InputSource[];
  description?: string;
};

export interface InputSource {
  language?: string;
  input_source_id?: string;
  input_mode_id?: string;
}

export type VariableCondition = {
  type: "variable_if" | "variable_unless";
  name: string | number | boolean;
  value: string | number;
  description?: string;
};

export type EventChangedCondition = {
  type: "event_changed_if" | "event_changed_unless";
  value: boolean;
  description?: string;
};

export interface SimultaneousFrom {
  key_code: KeyCode;
}

export interface SimultaneousOptions {
  key_down_order?: "insensitive" | "strict" | "strict_inverse";
  detect_key_down_uninterruptedly?: boolean;
}

export interface From {
  key_code?: KeyCode;
  simultaneous?: SimultaneousFrom[];
  simultaneous_options?: SimultaneousOptions;
  modifiers?: Modifiers;
}

export interface Modifiers {
  optional?: ModifiersKeys[];
  mandatory?: ModifiersKeys[];
}

/**
 * @see https://karabiner-elements.pqrs.org/docs/json/complex-modifications-manipulator-definition/to/
 */
export interface To {
  key_code?: KeyCode;
  consumer_key_code?: string;
  modifiers?: ModifiersKeys[];
  shell_command?: string;
  set_variable?: {
    name: string;
    value: boolean | number | string;
  };
  mouse_key?: MouseKey;
  pointing_button?: string;
  software_function?: SoftwareFunction;
  hold_down_milliseconds?: number;
  repeat?: boolean;
}

export interface MouseKey {
  y?: number;
  x?: number;
  speed_multiplier?: number;
  vertical_wheel?: number;
  horizontal_wheel?: number;
}

export interface SoftwareFunction {
  iokit_power_management_sleep_system?: Record<string, never>;
}

export interface SimpleModification {
  from: {
    key_code?: KeyCode;
    consumer_key_code?: string;
  };
  to: To[];
}

export interface KarabinerDevice {
  disable_built_in_keyboard_if_exists?: boolean;
  fn_function_keys?: unknown[];
  identifiers: Identifiers;
  ignore?: boolean;
  manipulate_caps_lock_led?: boolean;
  simple_modifications?: SimpleModification[];
  [key: string]: unknown;
}

export interface KarabinerProfile {
  name: string;
  complex_modifications: {
    rules: KarabinerRules[];
    [key: string]: unknown;
  };
  devices?: KarabinerDevice[];
  virtual_hid_keyboard?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface KarabinerConfig {
  global: {
    show_in_menu_bar: boolean;
    [key: string]: unknown;
  };
  profiles: KarabinerProfile[];
  [key: string]: unknown;
}
