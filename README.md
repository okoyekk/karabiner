# Karabiner configuration

My [Karabiner-Elements](https://karabiner-elements.pqrs.org/) setup, forked from [@mxstbr/karabiner](https://github.com/mxstbr/karabiner).

Shortcuts live in [mappings.json](./mappings.json) and compile into `karabiner.json` with a small local web UI for editing them.

## Files

- [mappings.json](./mappings.json) holds your Hyper key shortcuts and sublayers.
- [mappings-schema.ts](./mappings-schema.ts) defines allowed key codes, ordering, and validation, shared by the compiler, server, and web UI.
- [rules.ts](./rules.ts) and [utils.ts](./utils.ts) compile `mappings.json` plus the base rules (Caps Lock to Hyper, Escape remaps, Keychron K6 `home` to play/pause) into `karabiner.json`, keeping other Karabiner-managed profiles, devices, and `virtual_hid_keyboard` settings intact.
- [server.js](./server.js) and [gui/](./gui/) serve a localhost-only editor at `http://127.0.0.1:3000` with keycap previews, app and key code autocomplete, keystroke recording, and atomic saves.

## Default shortcuts

Base rules:

- Hold Caps Lock for Hyper (tapping it toggles Caps Lock as usual)
- `Shift + Esc` sends `~`
- `Cmd + Esc` sends ``Cmd + ` `` (next window)
- `Cmd + Shift + Esc` sends `Cmd + ~` (previous window)
- Keychron K6 `Home` sends play/pause

Hyper layers in `mappings.json`:

- Base (`Hyper + key`): `Space` opens Google, `J/K/I/L` act as arrow keys, `B/N/M` trigger Homerow (`⌃⌘B`, `⌃⌘N`, `⌃⌘M`).
- Apps (`Hyper + A + key`): launches Chrome, Safari, Discord, iTerm, VS Code, Obsidian, and other apps.
- Sites (`Hyper + S + key`): opens Reddit, ChatGPT, Gemini, Claude, and Monkeytype.
- Shell (`Hyper + X + key`): runs shell commands.

## Setup

1. Install and start [Karabiner-Elements](https://karabiner-elements.pqrs.org/).
2. Clone or symlink this repo at `~/.config/karabiner`.
3. Run `yarn run build` to generate `karabiner.json`.
4. If Karabiner ignores the symlinked config, restart `karabiner_console_user_server`:
   ```bash
   launchctl stop gui/$(id -u)/org.pqrs.karabiner.karabiner_console_user_server
   launchctl start gui/$(id -u)/org.pqrs.karabiner.karabiner_console_user_server
   ```

Requires Node.js 24+ (or 22.18+ with native TypeScript execution). Run `yarn install` only if you need Prettier.

## Commands

| Command | What it does |
| --- | --- |
| `yarn run gui` | Starts the editor at `http://127.0.0.1:3000` |
| `yarn run build` | Validates `mappings.json` and writes `karabiner.json` |
| `yarn run watch` | Rebuilds `karabiner.json` when `mappings.json` or `.ts` files change |
| `yarn run test` | Runs tests with `node:test` |
| `yarn run typecheck` | Runs `tsc --noEmit` |
| `yarn run format` | Formats source files with Prettier |

## License

Copyright (c) 2022 Maximilian Stoiber, licensed under the [MIT license](./LICENSE.md).
