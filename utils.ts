import type { To, KeyCode, Manipulator, KarabinerRules } from "./types.ts";

/**
 * Custom way to describe a command in a layer
 */
export interface LayerCommand {
  to: To[];
  description?: string;
}

export type HyperKeySublayer = {
  // The ? is necessary, otherwise we'd have to define something for _every_ key code
  [key_code in KeyCode]?: LayerCommand;
};

/**
 * Escape a string for safe inclusion as a single POSIX shell argument.
 */
export function escapeShellArg(arg: string): string {
  return `'${arg.replace(/'/g, "'\\''")}'`;
}

/**
 * Create a Hyper Key sublayer, where every command is prefixed with a key
 * e.g. Hyper + A ("App") is the "open applications" layer, I can press
 * e.g. Hyper + A + S ("Google Chrome") to open Chrome
 */
export function createHyperSubLayer(
  sublayer_key: KeyCode,
  commands: HyperKeySublayer,
  allSubLayerVariables: string[]
): Manipulator[] {
  assertNoRecursiveSublayerShortcut(sublayer_key, commands);
  const subLayerVariableName = generateSubLayerVariableName(sublayer_key);

  return [
    // When Hyper + sublayer_key is pressed, set the variable to 1; on key_up, set it to 0 again
    {
      description: `Toggle Hyper sublayer ${sublayer_key}`,
      type: "basic",
      from: {
        key_code: sublayer_key,
        modifiers: {
          optional: ["any"],
        },
      },
      to_after_key_up: [
        {
          set_variable: {
            name: subLayerVariableName,
            // The default value of a variable is 0: https://karabiner-elements.pqrs.org/docs/json/complex-modifications-manipulator-definition/conditions/variable/
            // That means by using 0 and 1 we can filter for "0" in the conditions below and it'll work on startup
            value: 0,
          },
        },
      ],
      to: [
        {
          set_variable: {
            name: subLayerVariableName,
            value: 1,
          },
        },
      ],
      // This enables us to press other sublayer keys in the current sublayer
      // (e.g. Hyper + A > S even though Hyper + S is also a sublayer)
      // basically, only trigger a sublayer if no other sublayer is active
      conditions: [
        ...allSubLayerVariables
          .filter(
            (subLayerVariable) => subLayerVariable !== subLayerVariableName
          )
          .map((subLayerVariable) => ({
            type: "variable_if" as const,
            name: subLayerVariable,
            value: 0,
          })),
        {
          type: "variable_if",
          name: "hyper",
          value: 1,
        },
      ],
    },
    // Define the individual commands that are meant to trigger in the sublayer
    ...(Object.keys(commands) as KeyCode[]).map((command_key): Manipulator => {
      const command = commands[command_key]!;
      return {
        ...command,
        type: "basic" as const,
        from: {
          key_code: command_key,
          modifiers: {
            optional: ["any"],
          },
        },
        // Only trigger this command if the variable is 1 (i.e., if Hyper + sublayer is held)
        conditions: [
          {
            type: "variable_if",
            name: subLayerVariableName,
            value: 1,
          },
        ],
      };
    }),
  ];
}

function isLayerCommand(
  value: HyperKeySublayer | LayerCommand
): value is LayerCommand {
  return "to" in value && Array.isArray(value.to);
}

/**
 * Create all hyper sublayers. This needs to be a single function, as we need to
 * have all the hyper variable names in order to filter them and make sure only one
 * activates at a time.
 */
export function createHyperSubLayers(subLayers: {
  [key_code in KeyCode]?: HyperKeySublayer | LayerCommand;
}): KarabinerRules[] {
  // Only include actual sublayers — direct commands never set a sublayer variable
  const allSubLayerVariables = Object.entries(subLayers)
    .filter(
      (entry): entry is [KeyCode, HyperKeySublayer] =>
        entry[1] !== undefined && !isLayerCommand(entry[1])
    )
    .map(([sublayer_key]) => generateSubLayerVariableName(sublayer_key));

  return Object.entries(subLayers).flatMap(([key, value]): KarabinerRules[] => {
    if (!value) {
      return [];
    }

    if (isLayerCommand(value)) {
      return [
        {
          description: value.description
            ? `Hyper Key + ${key} (${value.description})`
            : `Hyper Key + ${key}`,
          manipulators: [
            {
              ...value,
              type: "basic" as const,
              from: {
                key_code: key as KeyCode,
                modifiers: {
                  optional: ["any"],
                },
              },
              conditions: [
                {
                  type: "variable_if",
                  name: "hyper",
                  value: 1,
                },
                ...allSubLayerVariables.map((subLayerVariable) => ({
                  type: "variable_if" as const,
                  name: subLayerVariable,
                  value: 0,
                })),
              ],
            },
          ],
        },
      ];
    }

    return [
      {
        description: `Hyper Key sublayer "${key}"`,
        manipulators: createHyperSubLayer(
          key as KeyCode,
          value,
          allSubLayerVariables
        ),
      },
    ];
  });
}

export function generateSubLayerVariableName(key: KeyCode): string {
  return `hyper_sublayer_${key}`;
}

function assertNoRecursiveSublayerShortcut(
  sublayer_key: KeyCode,
  commands: HyperKeySublayer
): void {
  if (commands[sublayer_key]) {
    throw new Error(
      `Hyper sublayer "${sublayer_key}" cannot define a shortcut on "${sublayer_key}" because that key is reserved to activate the sublayer.`
    );
  }
}

/**
 * Shortcut for "open" shell command with safe POSIX shell quoting.
 */
export function open(...what: string[]): LayerCommand {
  return {
    to: what.map((w) => ({
      shell_command: `open ${escapeShellArg(w)}`,
    })),
    description: `Open ${what.join(" & ")}`,
  };
}

/**
 * Utility function to create a LayerCommand from a tagged template literal
 * where each line is a shell command to be executed.
 */
export function shell(
  strings: TemplateStringsArray,
  ...values: unknown[]
): LayerCommand {
  const commands = strings.reduce((acc, str, i) => {
    const value = i < values.length ? String(values[i]) : "";
    const lines = (str + value)
      .split("\n")
      .filter((line) => line.trim() !== "");
    acc.push(...lines);
    return acc;
  }, [] as string[]);

  return {
    to: commands.map((command) => ({
      shell_command: command.trim(),
    })),
    description: commands.join(" && "),
  };
}

/**
 * Shortcut for "Open an app" command with safe POSIX shell quoting.
 */
export function app(name: string): LayerCommand {
  const appBundle = name.endsWith(".app") ? name : `${name}.app`;
  return {
    to: [
      {
        shell_command: `open -a ${escapeShellArg(appBundle)}`,
      },
    ],
    description: `Open ${name}`,
  };
}
