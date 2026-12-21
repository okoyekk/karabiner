// Local Karabiner mapping editor. Schema comes from /api/schema (mappings-schema.ts).

const KEYBOARD_ROWS = [
  [
    { key: "grave_accent_and_tilde", label: "~" },
    { key: "1", label: "1" }, { key: "2", label: "2" }, { key: "3", label: "3" },
    { key: "4", label: "4" }, { key: "5", label: "5" }, { key: "6", label: "6" },
    { key: "7", label: "7" }, { key: "8", label: "8" }, { key: "9", label: "9" },
    { key: "0", label: "0" }, { key: "hyphen", label: "-" }, { key: "equal_sign", label: "=" },
    { key: "delete_or_backspace", label: "Delete", u: 1.5 },
  ],
  [
    { key: "tab", label: "Tab", u: 1.5 },
    { key: "q", label: "Q" }, { key: "w", label: "W" }, { key: "e", label: "E" },
    { key: "r", label: "R" }, { key: "t", label: "T" }, { key: "y", label: "Y" },
    { key: "u", label: "U" }, { key: "i", label: "I" }, { key: "o", label: "O" },
    { key: "p", label: "P" }, { key: "open_bracket", label: "[" },
    { key: "close_bracket", label: "]" }, { key: "backslash", label: "\\" },
  ],
  [
    { key: "caps_lock", label: "Caps Lock", u: 1.75, fixedSublabel: "Hyper" },
    { key: "a", label: "A" }, { key: "s", label: "S" }, { key: "d", label: "D" },
    { key: "f", label: "F" }, { key: "g", label: "G" }, { key: "h", label: "H" },
    { key: "j", label: "J" }, { key: "k", label: "K" }, { key: "l", label: "L" },
    { key: "semicolon", label: ";" }, { key: "quote", label: "'" },
    { key: "return_or_enter", label: "Return", u: 1.75 },
  ],
  [
    { label: "Shift", u: 2.25, disabled: true },
    { key: "z", label: "Z" }, { key: "x", label: "X" }, { key: "c", label: "C" },
    { key: "v", label: "V" }, { key: "b", label: "B" }, { key: "n", label: "N" },
    { key: "m", label: "M" }, { key: "comma", label: "," }, { key: "period", label: "." },
    { key: "slash", label: "/" },
    { label: "Shift", u: 2.25, disabled: true },
  ],
  [
    { label: "Ctrl", u: 1.25, disabled: true },
    { label: "Opt", u: 1.25, disabled: true },
    { label: "Cmd", u: 1.25, disabled: true },
    { key: "spacebar", label: "Space", u: 6.25 },
    { label: "Cmd", u: 1.25, disabled: true },
    { label: "Opt", u: 1.25, disabled: true },
    { key: "left_arrow", label: "←" }, { key: "up_arrow", label: "↑" },
    { key: "down_arrow", label: "↓" }, { key: "right_arrow", label: "→" },
  ],
];

const KEY_SYMBOLS = {
  left_arrow: "←", right_arrow: "→", up_arrow: "↑", down_arrow: "↓",
  spacebar: "Space", return_or_enter: "↩", delete_or_backspace: "⌫",
  delete_forward: "⌦", escape: "Esc", tab: "⇥", grave_accent_and_tilde: "`",
  hyphen: "-", equal_sign: "=", open_bracket: "[", close_bracket: "]",
  backslash: "\\", semicolon: ";", quote: "'", comma: ",", period: ".", slash: "/",
};

const APP_SHORT_NAMES = {
  "Google Chrome": "Chrome",
  "Visual Studio Code": "VS Code",
  "Sublime Text": "Sublime",
  "iPhone Mirroring": "iPhone",
};

const BROWSER_CODE_MAP = {
  Space: "spacebar", Tab: "tab", Enter: "return_or_enter", Escape: "escape",
  Backspace: "delete_or_backspace", Delete: "delete_forward",
  ArrowUp: "up_arrow", ArrowDown: "down_arrow", ArrowLeft: "left_arrow", ArrowRight: "right_arrow",
  Home: "home", End: "end", PageUp: "page_up", PageDown: "page_down",
  Backquote: "grave_accent_and_tilde", Minus: "hyphen", Equal: "equal_sign",
  BracketLeft: "open_bracket", BracketRight: "close_bracket", Backslash: "backslash",
  Semicolon: "semicolon", Quote: "quote", Comma: "comma", Period: "period", Slash: "slash",
};

const URL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const MOD_MAP = [
  ["control", "right_control", "left_control", "control"],
  ["shift", "right_shift", "left_shift", "shift"],
  ["option", "right_option", "left_option", "option"],
  ["command", "right_command", "left_command", "command"],
];

const state = {
  schema: null,
  validKeys: new Set(),
  reservedBaseKeys: new Set(),
  mappings: {},
  currentLayer: "none",
  selectedKey: null,
  dirty: false,
  saving: false,
  recording: false,
  originalTo: null,
};

const $ = (id) => document.getElementById(id);
const el = {
  keyboard: $("keyboard"),
  layerTabs: $("layer-tabs"),
  totalCount: $("total-count"),
  sublayerActions: $("sublayer-actions"),
  btnRename: $("btn-rename-sublayer"),
  renameForm: $("rename-form"),
  renameInput: $("rename-input"),
  btnCancelRename: $("btn-cancel-rename"),
  btnDeleteSublayer: $("btn-delete-sublayer"),
  layerHint: $("layer-hint"),
  saveStatus: $("save-status"),
  btnSave: $("btn-save"),
  btnSaveLabel: $("btn-save-label"),
  btnDiscard: $("btn-discard"),
  loadError: $("load-error"),
  loadErrorText: $("load-error-text"),
  btnRetry: $("btn-retry"),
  drawer: $("editor-drawer"),
  drawerBackdrop: $("drawer-backdrop"),
  drawerTitle: $("drawer-title"),
  btnCloseDrawer: $("btn-close-drawer"),
  form: $("mapping-form"),
  actionType: $("action-type"),
  optionSublayer: $("option-sublayer"),
  appName: $("app-name"),
  appSuggestions: $("app-suggestions"),
  openUrl: $("open-url"),
  openUrlError: $("open-url-error"),
  shellCommand: $("shell-command"),
  toKey: $("to-key"),
  toKeyError: $("to-key-error"),
  keyCodeSuggestions: $("keycode-suggestions"),
  btnRecordKey: $("btn-record-key"),
  toPreservedNote: $("to-preserved-note"),
  sublayerLabel: $("sublayer-label"),
  note: $("mapping-note"),
  btnClearKey: $("btn-clear-key"),
  toasts: $("toasts"),
  mods: {
    control: $("mod-control"),
    shift: $("mod-shift"),
    option: $("mod-option"),
    command: $("mod-command"),
  },
  groups: {
    app: $("group-app"),
    open: $("group-open"),
    shell: $("group-shell"),
    to: $("group-to"),
    sublayer: $("group-sublayer"),
    note: $("group-note"),
  },
};

const keyButtons = new Map();

function buildKeyboard() {
  el.keyboard.textContent = "";
  keyButtons.clear();

  for (const row of KEYBOARD_ROWS) {
    const rowEl = document.createElement("div");
    rowEl.className = "keyboard-row";

    for (const spec of row) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "keycap";
      if (spec.u) btn.style.setProperty("--u", String(spec.u));

      const label = document.createElement("span");
      label.className = "key-label";
      label.textContent = spec.label;
      btn.appendChild(label);

      const sublabel = document.createElement("span");
      sublabel.className = "key-sublabel";
      if (spec.fixedSublabel) sublabel.textContent = spec.fixedSublabel;
      btn.appendChild(sublabel);

      if (spec.disabled || !spec.key) {
        btn.disabled = true;
      } else {
        btn.dataset.key = spec.key;
        btn.addEventListener("click", () => onKeyClick(spec.key));
        keyButtons.set(spec.key, btn);
      }
      rowEl.appendChild(btn);
    }

    el.keyboard.appendChild(rowEl);
  }
}

async function init() {
  buildKeyboard();
  bindEvents();
  await loadAll();
}

async function loadAll() {
  el.loadError.hidden = true;
  try {
    const [schemaRes, mappingsRes, appsRes] = await Promise.all([
      fetch("/api/schema", { cache: "no-store" }),
      fetch("/api/mappings", { cache: "no-store" }),
      fetch("/api/apps", { cache: "no-store" }).catch(() => null),
    ]);

    if (!schemaRes.ok) throw new Error(`Schema request failed (${schemaRes.status})`);
    if (!mappingsRes.ok) throw new Error(`Mappings request failed (${mappingsRes.status})`);

    state.schema = await schemaRes.json();
    state.validKeys = new Set(state.schema.validKeyCodes);
    state.reservedBaseKeys = new Set(state.schema.reservedBaseKeys);
    state.mappings = orderMappings(await mappingsRes.json());
    setDirty(false);

    fillDatalist(el.keyCodeSuggestions, state.schema.validKeyCodes);
    if (appsRes && appsRes.ok) {
      const data = await appsRes.json();
      if (Array.isArray(data.apps)) fillDatalist(el.appSuggestions, data.apps);
    }

    render();
  } catch (err) {
    el.loadErrorText.textContent = `Could not load config from server: ${err.message}`;
    el.loadError.hidden = false;
  }
}

function fillDatalist(datalist, values) {
  datalist.textContent = "";
  for (const val of values) {
    const opt = document.createElement("option");
    opt.value = val;
    datalist.appendChild(opt);
  }
}

function bindEvents() {
  el.btnRetry.addEventListener("click", loadAll);
  el.btnSave.addEventListener("click", saveToServer);
  el.btnDiscard.addEventListener("click", discardChanges);
  el.btnCloseDrawer.addEventListener("click", closeDrawer);
  el.drawerBackdrop.addEventListener("click", closeDrawer);
  el.form.addEventListener("submit", submitKeyForm);
  el.btnClearKey.addEventListener("click", clearSelectedKey);
  el.btnRecordKey.addEventListener("click", toggleRecording);
  el.btnRename.addEventListener("click", openRename);
  el.btnCancelRename.addEventListener("click", closeRename);
  el.renameForm.addEventListener("submit", submitRename);
  el.btnDeleteSublayer.addEventListener("click", deleteCurrentSublayer);

  el.actionType.addEventListener("change", () => {
    stopRecording();
    showFields(el.actionType.value);
    validateOpenUrl();
    validateToKey();
  });
  el.openUrl.addEventListener("input", validateOpenUrl);
  el.toKey.addEventListener("input", validateToKey);

  document.addEventListener("keydown", (e) => {
    if (state.recording) {
      handleRecordedKey(e);
      return;
    }
    if (e.key === "Escape") {
      if (!el.renameForm.hidden) {
        closeRename();
      } else if (el.drawer.classList.contains("is-open")) {
        closeDrawer();
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (state.dirty && !state.saving) saveToServer();
    }
  });

  window.addEventListener("beforeunload", (e) => {
    if (state.dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

function isMetadataKey(key) {
  return state.schema?.metadataKeys.includes(key) ?? key.startsWith("_");
}

function isReservedKey(key) {
  return (
    state.reservedBaseKeys.has(key) ||
    (state.currentLayer !== "none" && key === state.currentLayer)
  );
}

function orderMappings(mappings) {
  const ordered = {};
  const keys = [
    ...(state.schema?.metadataKeys || []),
    ...(state.schema?.priorityMappingKeys || []),
  ];
  for (const key of keys) {
    if (key in mappings) ordered[key] = mappings[key];
  }
  for (const [key, value] of Object.entries(mappings)) {
    if (!(key in ordered)) ordered[key] = value;
  }
  return ordered;
}

function getSublayerName(key) {
  const sub = state.mappings[key];
  if (sub && typeof sub.label === "string" && sub.label.trim()) return sub.label.trim();
  return state.schema?.defaultSublayerLabels[key]?.shortName || `Layer ${formatKey(key)}`;
}

function formatKey(key) {
  return KEY_SYMBOLS[key] || key.replace(/_/g, " ").toUpperCase();
}

function formatTo(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return "Action";
  const first = steps[0] || {};
  const mods = first.modifiers || [];
  let prefix = "";
  if (mods.some((m) => m.includes("control"))) prefix += "⌃";
  if (mods.some((m) => m.includes("option"))) prefix += "⌥";
  if (mods.some((m) => m.includes("shift"))) prefix += "⇧";
  if (mods.some((m) => m.includes("command"))) prefix += "⌘";

  const target = first.key_code
    ? formatKey(first.key_code)
    : first.consumer_key_code
      ? first.consumer_key_code.replace(/_/g, " ")
      : "Step";
  return `${prefix}${target}${steps.length > 1 ? ` +${steps.length - 1}` : ""}`;
}

function getPreview(key, mapping) {
  if (!mapping) return "";
  if (mapping.type === "sublayer") return getSublayerName(key);
  if (mapping.type === "app") return APP_SHORT_NAMES[mapping.value] || mapping.value;
  if (mapping.type === "open") {
    try {
      const host = new URL(mapping.value).hostname.replace(/^www\./, "");
      const parts = host.split(".");
      return parts.length >= 2 ? parts[0] : host;
    } catch {
      return "URL";
    }
  }
  if (mapping.type === "shell") {
    const first = String(mapping.value || "").trim().split(/\s+/)[0];
    return first ? `$ ${first}` : "Shell";
  }
  if (mapping.type === "to") return formatTo(mapping.value);
  return "";
}

function getTooltip(key, mapping) {
  if (state.reservedBaseKeys.has(key)) {
    return `${formatKey(key)} is the Hyper trigger (tap for Caps Lock, hold for Hyper).`;
  }
  if (isReservedKey(key)) {
    return `${formatKey(key)} opens this sublayer.`;
  }
  if (!mapping) return `${formatKey(key)} (unmapped)`;

  let desc = "";
  if (mapping.type === "sublayer") {
    const count = mapping.mappings ? Object.keys(mapping.mappings).length : 0;
    desc = `${getSublayerName(key)} sublayer (${count})`;
  } else if (mapping.type === "app") {
    desc = `App: ${mapping.value}`;
  } else if (mapping.type === "open") {
    desc = mapping.value;
  } else if (mapping.type === "shell") {
    desc = `$ ${mapping.value}`;
  } else if (mapping.type === "to") {
    desc = formatTo(mapping.value);
  }
  if (mapping.note) desc += ` — ${mapping.note}`;
  return `${formatKey(key)} → ${desc}`;
}

function getMapping(key) {
  if (state.currentLayer === "none") return state.mappings[key] || null;
  if (key === state.currentLayer) return null;
  return state.mappings[state.currentLayer]?.mappings?.[key] || null;
}

function render() {
  if (state.currentLayer !== "none" && state.mappings[state.currentLayer]?.type !== "sublayer") {
    state.currentLayer = "none";
  }
  renderTabs();
  renderKeyboard();
  renderMeta();
}

function renderTabs() {
  el.layerTabs.textContent = "";
  let baseCount = 0;
  let totalShortcuts = 0;
  const sublayers = [];

  for (const [key, val] of Object.entries(state.mappings)) {
    if (isMetadataKey(key) || !val) continue;
    if (val.type === "sublayer") {
      const count = val.mappings ? Object.keys(val.mappings).length : 0;
      totalShortcuts += count;
      sublayers.push({ key, name: getSublayerName(key), count });
    } else {
      baseCount += 1;
      totalShortcuts += 1;
    }
  }

  el.layerTabs.appendChild(makeTab("none", null, "Base", baseCount));
  for (const sub of sublayers) {
    el.layerTabs.appendChild(makeTab(sub.key, formatKey(sub.key), sub.name, sub.count));
  }

  el.totalCount.textContent = `${totalShortcuts} shortcut${totalShortcuts === 1 ? "" : "s"}`;
  el.totalCount.hidden = state.currentLayer !== "none";
}

function makeTab(id, keyText, name, count) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("role", "tab");
  btn.className = "layer-tab";
  btn.setAttribute("aria-selected", String(state.currentLayer === id));

  if (keyText) {
    const k = document.createElement("span");
    k.className = "tab-key";
    k.textContent = keyText;
    btn.appendChild(k);
  }

  const label = document.createElement("span");
  label.textContent = name;
  btn.appendChild(label);

  const badge = document.createElement("span");
  badge.className = "tab-count";
  badge.textContent = String(count);
  btn.appendChild(badge);

  btn.addEventListener("click", () => {
    closeRename();
    closeDrawer();
    state.currentLayer = id;
    render();
  });

  return btn;
}

function renderMeta() {
  const isSub = state.currentLayer !== "none";
  el.sublayerActions.hidden = !isSub;
  el.layerHint.textContent = isSub
    ? `Hold Caps Lock + ${formatKey(state.currentLayer)}, then press a key.`
    : "Hold Caps Lock + key. Click a key to edit, or a sublayer key to open it.";
}

function renderKeyboard() {
  for (const [key, btn] of keyButtons) {
    btn.classList.remove("is-mapped", "is-sublayer", "is-reserved", "is-selected");
    const sublabel = btn.querySelector(".key-sublabel");
    const mapping = getMapping(key);
    const reservedBase = state.reservedBaseKeys.has(key);
    const reservedSub = state.currentLayer !== "none" && key === state.currentLayer;

    btn.disabled = reservedBase;

    if (reservedBase) {
      btn.classList.add("is-reserved");
      if (sublabel) sublabel.textContent = "Hyper";
    } else if (reservedSub) {
      btn.classList.add("is-reserved");
      if (sublabel) sublabel.textContent = "Trigger";
    } else if (mapping?.type === "sublayer" && state.currentLayer === "none") {
      btn.classList.add("is-sublayer");
      if (sublabel) sublabel.textContent = getPreview(key, mapping);
    } else if (mapping && mapping.type !== "sublayer") {
      btn.classList.add("is-mapped");
      if (sublabel) sublabel.textContent = getPreview(key, mapping);
    } else if (sublabel) {
      sublabel.textContent = "";
    }

    const tooltip = getTooltip(key, mapping);
    btn.title = tooltip;
    btn.setAttribute("aria-label", tooltip);

    if (state.selectedKey === key) btn.classList.add("is-selected");
  }
}

function onKeyClick(key) {
  if (isReservedKey(key)) return;
  const mapping = getMapping(key);
  if (state.currentLayer === "none" && mapping?.type === "sublayer") {
    closeDrawer();
    state.currentLayer = key;
    render();
    return;
  }
  state.selectedKey = key;
  openDrawer(key, mapping);
  renderKeyboard();
}

function hasExtraToProps(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return false;
  if (steps.length > 1) return true;
  const first = steps[0] || {};
  if (Object.keys(first).some((k) => k !== "key_code" && k !== "modifiers")) return true;
  return (first.modifiers || []).some((m) => m.startsWith("right_") || m === "fn" || m === "caps_lock");
}

function openDrawer(key, mapping) {
  stopRecording();
  const title =
    state.currentLayer === "none"
      ? `Hyper + ${formatKey(key)}`
      : `Hyper + ${formatKey(state.currentLayer)} → ${formatKey(key)}`;
  el.drawerTitle.textContent = title;

  el.optionSublayer.hidden = state.currentLayer !== "none";
  el.optionSublayer.disabled = state.currentLayer !== "none";

  el.appName.value = "";
  el.openUrl.value = "";
  el.shellCommand.value = "";
  el.toKey.value = "";
  el.sublayerLabel.value = "";
  el.note.value = "";
  el.toPreservedNote.hidden = true;
  for (const box of Object.values(el.mods)) box.checked = false;
  state.originalTo = null;

  if (mapping && mapping.type !== "sublayer") {
    el.actionType.value = mapping.type;
    el.btnClearKey.hidden = false;
    el.note.value = mapping.note || "";

    if (mapping.type === "app") el.appName.value = mapping.value || "";
    if (mapping.type === "open") el.openUrl.value = mapping.value || "";
    if (mapping.type === "shell") el.shellCommand.value = mapping.value || "";
    if (mapping.type === "to") {
      state.originalTo = structuredClone(mapping.value);
      const first = mapping.value[0] || {};
      const mods = first.modifiers || [];
      el.toKey.value = first.key_code || "";
      el.mods.control.checked = mods.some((m) => m.includes("control"));
      el.mods.shift.checked = mods.some((m) => m.includes("shift"));
      el.mods.option.checked = mods.some((m) => m.includes("option"));
      el.mods.command.checked = mods.some((m) => m.includes("command"));

      if (hasExtraToProps(mapping.value)) {
        el.toPreservedNote.textContent =
          "Extra properties (multiple steps, right-side modifiers, repeat/hold) are kept when you save.";
        el.toPreservedNote.hidden = false;
      }
    }
  } else {
    el.actionType.value = "none";
    el.btnClearKey.hidden = true;
  }

  showFields(el.actionType.value);
  validateOpenUrl();
  validateToKey();

  el.drawer.classList.add("is-open");
  el.drawer.setAttribute("aria-hidden", "false");
  el.drawerBackdrop.hidden = false;
}

function closeDrawer() {
  stopRecording();
  if (!el.drawer.classList.contains("is-open") && state.selectedKey === null) return;
  el.drawer.classList.remove("is-open");
  el.drawer.setAttribute("aria-hidden", "true");
  el.drawerBackdrop.hidden = true;
  state.selectedKey = null;
  state.originalTo = null;
  renderKeyboard();
}

function showFields(type) {
  for (const [name, node] of Object.entries(el.groups)) {
    node.hidden = name === "note" ? type === "none" || type === "sublayer" : name !== type;
  }
}

function toggleRecording() {
  if (state.recording) {
    stopRecording();
    return;
  }
  state.recording = true;
  el.btnRecordKey.classList.add("is-recording");
  el.btnRecordKey.textContent = "Press key…";
}

function stopRecording() {
  if (!state.recording) return;
  state.recording = false;
  el.btnRecordKey.classList.remove("is-recording");
  el.btnRecordKey.textContent = "Record";
}

function handleRecordedKey(e) {
  e.preventDefault();
  e.stopPropagation();
  if (e.key === "Escape") {
    stopRecording();
    return;
  }
  if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;

  let code = BROWSER_CODE_MAP[e.code] || null;
  if (!code && /^Key([A-Z])$/.test(e.code)) code = e.code.slice(3).toLowerCase();
  if (!code && /^Digit([0-9])$/.test(e.code)) code = e.code.slice(5);
  if (!code && /^F([1-9]|1[0-9]|20)$/.test(e.code)) code = e.code.toLowerCase();
  stopRecording();

  if (!code || !state.validKeys.has(code)) {
    toast(`Unsupported key: ${e.code}`, "error");
    return;
  }

  el.toKey.value = code;
  el.mods.control.checked = e.ctrlKey;
  el.mods.shift.checked = e.shiftKey;
  el.mods.option.checked = e.altKey;
  el.mods.command.checked = e.metaKey;
  validateToKey();
}

function buildToValue(toKey) {
  const steps = Array.isArray(state.originalTo) ? state.originalTo : [];
  const first = { ...(steps[0] || {}) };
  const origMods = Array.isArray(first.modifiers) ? first.modifiers : [];

  const nextMods = [];
  for (const [uiKey, rightMod, leftMod, genericMod] of MOD_MAP) {
    if (!el.mods[uiKey].checked) continue;
    nextMods.push(
      origMods.includes(rightMod)
        ? rightMod
        : origMods.includes(genericMod)
          ? genericMod
          : leftMod
    );
  }
  for (const mod of origMods) {
    if ((mod === "fn" || mod === "caps_lock") && !nextMods.includes(mod)) {
      nextMods.push(mod);
    }
  }

  if (toKey) {
    first.key_code = toKey;
  } else {
    delete first.key_code;
  }
  if (nextMods.length > 0) {
    first.modifiers = nextMods;
  } else {
    delete first.modifiers;
  }

  return [first, ...steps.slice(1)];
}

function submitKeyForm(e) {
  e.preventDefault();
  stopRecording();
  const key = state.selectedKey;
  if (!key || isReservedKey(key)) return;

  const type = el.actionType.value;
  if (type === "none") {
    clearSelectedKey();
    return;
  }

  if (type === "sublayer") {
    if (state.currentLayer !== "none") return;
    const label = el.sublayerLabel.value.trim();
    const obj = { type: "sublayer", mappings: {} };
    if (label) obj.label = label;
    state.mappings[key] = obj;
    state.mappings = orderMappings(state.mappings);
    setDirty(true);
    closeDrawer();
    state.currentLayer = key;
    render();
    return;
  }

  let value;
  if (type === "app") {
    value = el.appName.value.trim();
    if (!value) return toast("Enter an app name.", "error");
  } else if (type === "open") {
    value = el.openUrl.value.trim();
    if (!value || !URL_SCHEME_RE.test(value)) {
      validateOpenUrl(true);
      return;
    }
  } else if (type === "shell") {
    value = el.shellCommand.value.trim();
    if (!value) return toast("Enter a shell command.", "error");
  } else if (type === "to") {
    const toKey = el.toKey.value.trim();
    const hasNonKeyAction =
      Array.isArray(state.originalTo) &&
      state.originalTo[0] &&
      Object.keys(state.originalTo[0]).some((k) => k !== "key_code" && k !== "modifiers");

    if (!toKey && !hasNonKeyAction) {
      validateToKey(true);
      return;
    }
    if (toKey && !state.validKeys.has(toKey)) {
      validateToKey(true);
      return;
    }
    value = buildToValue(toKey);
  }

  const obj = { type, value };
  const note = el.note.value.trim();
  if (note) obj.note = note;

  if (state.currentLayer === "none") {
    state.mappings[key] = obj;
  } else {
    state.mappings[state.currentLayer].mappings[key] = obj;
  }
  state.mappings = orderMappings(state.mappings);
  setDirty(true);
  closeDrawer();
  render();
}

function clearSelectedKey() {
  const key = state.selectedKey;
  if (!key) return;
  if (state.currentLayer === "none") {
    delete state.mappings[key];
  } else if (state.mappings[state.currentLayer]?.mappings) {
    delete state.mappings[state.currentLayer].mappings[key];
  }
  setDirty(true);
  closeDrawer();
  render();
}

function openRename() {
  const layer = state.currentLayer;
  if (layer === "none") return;
  el.renameInput.value = getSublayerName(layer);
  el.btnRename.hidden = true;
  el.renameForm.hidden = false;
  el.renameInput.focus();
  el.renameInput.select();
}

function closeRename() {
  el.renameForm.hidden = true;
  el.btnRename.hidden = false;
}

function submitRename(e) {
  e.preventDefault();
  const layer = state.currentLayer;
  if (layer === "none" || !state.mappings[layer]) return;
  const next = el.renameInput.value.trim();
  if (next) {
    state.mappings[layer].label = next;
  } else {
    delete state.mappings[layer].label;
  }
  closeRename();
  setDirty(true);
  render();
}

function deleteCurrentSublayer() {
  const layer = state.currentLayer;
  const sub = state.mappings[layer];
  if (layer === "none" || sub?.type !== "sublayer") return;

  const count = sub.mappings ? Object.keys(sub.mappings).length : 0;
  const msg = count
    ? `Delete sublayer ${formatKey(layer)} and its ${count} shortcut${count === 1 ? "" : "s"}?`
    : `Delete empty sublayer ${formatKey(layer)}?`;
  if (!window.confirm(msg)) return;

  delete state.mappings[layer];
  state.currentLayer = "none";
  setDirty(true);
  render();
}

async function saveToServer() {
  if (state.saving) return;
  state.saving = true;
  el.btnSave.disabled = true;
  el.btnSaveLabel.textContent = "Saving…";

  try {
    const res = await fetch("/api/mappings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(orderMappings(state.mappings)),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.details || data.error || `HTTP ${res.status}`);

    setDirty(false);
    toast("Saved and rebuilt karabiner.json", "success");
  } catch (err) {
    toast(`Save failed: ${err.message}`, "error");
  } finally {
    state.saving = false;
    el.btnSaveLabel.textContent = "Save";
    el.btnSave.disabled = !state.dirty;
  }
}

async function discardChanges() {
  if (!state.dirty || !window.confirm("Discard unsaved changes?")) return;
  closeDrawer();
  closeRename();
  try {
    const res = await fetch("/api/mappings", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.mappings = orderMappings(await res.json());
    setDirty(false);
    render();
    toast("Discarded changes", "success");
  } catch (err) {
    toast(`Could not reload mappings: ${err.message}`, "error");
  }
}

function setDirty(dirty) {
  state.dirty = dirty;
  el.saveStatus.hidden = !dirty;
  el.btnDiscard.hidden = !dirty;
  if (!state.saving) el.btnSave.disabled = !dirty;
}

function validateOpenUrl(force = false) {
  const value = el.openUrl.value.trim();
  const invalid = (force && !value) || (value !== "" && !URL_SCHEME_RE.test(value));
  el.openUrl.classList.toggle("is-invalid", invalid);
  el.openUrlError.hidden = !invalid;
  el.openUrlError.textContent = !value
    ? "Enter a URL."
    : 'Add a scheme like "https://".';
}

function validateToKey(force = false) {
  const value = el.toKey.value.trim();
  const invalid = (force && !value) || (value !== "" && !state.validKeys.has(value));
  el.toKey.classList.toggle("is-invalid", invalid);
  el.toKeyError.hidden = !invalid;
  el.toKeyError.textContent = !value
    ? "Enter a key code or click Record."
    : `Unknown key code "${value}".`;
}

function toast(message, type = "success") {
  const node = document.createElement("div");
  node.className = `toast ${type}`;

  const glyph = document.createElement("span");
  glyph.className = "toast-glyph";
  glyph.textContent = type === "success" ? "✓" : "!";

  const text = document.createElement("span");
  text.textContent = String(message);

  node.append(glyph, text);
  el.toasts.appendChild(node);

  setTimeout(() => {
    node.style.opacity = "0";
    node.style.transform = "translateY(6px)";
    setTimeout(() => node.remove(), 220);
  }, 3500);
}

document.addEventListener("DOMContentLoaded", init);
