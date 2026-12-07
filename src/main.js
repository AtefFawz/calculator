import { createState, currentValue, preview, reduce } from "./calculator.js";
import { toDisplay } from "./engine.js";
import { MAIN_KEYS, MEMORY_KEYS, SCIENTIFIC_KEYS, actionForKey, actionsForText } from "./keys.js";
import { initPwa } from "./pwa.js";
import { loadState, saveState, saveTheme } from "./storage.js";

const $ = (selector) => /** @type {HTMLElement} */ (document.querySelector(selector));

const root = document.documentElement;
const calculator = $(".calculator");
const expressionEl = $("#expression");
const resultEl = $("#result");
const angleBadge = $("#angle-badge");
const memoryBadge = $("#memory-badge");
const toast = $("#toast");
const historyDialog = /** @type {HTMLDialogElement} */ ($("#history-dialog"));
const historyList = $("#history-list");
const historyEmpty = $("#history-empty");
const scientificToggle = $("#scientific-toggle");
const themeSwitch = $("#theme-toggle");

const saved = loadState();
let state = createState({ angle: saved.angle, memory: saved.memory, ans: saved.ans, history: saved.history });
let scientificOpen = saved.scientific;
let inverse = false;
let toastTimer = 0;

/* Keys ------------------------------------------------------------------ */

/** @type {{ el: HTMLButtonElement, def: import("./keys.js").KeyDef }[]} */
const builtKeys = [];

function buildKeys(container, keys) {
  for (const def of keys) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `key${def.variant ? ` key--${def.variant}` : ""}`;
    el.textContent = def.label;
    el.setAttribute("aria-label", def.aria);
    if (def.ui) el.dataset.ui = def.ui;
    if (def.ui === "inv" || def.ui === "angle") el.setAttribute("aria-pressed", "false");
    container.append(el);
    builtKeys.push({ el, def });
  }
}

buildKeys($("#scientific-pad"), SCIENTIFIC_KEYS);
buildKeys($("#memory-pad"), MEMORY_KEYS);
buildKeys($("#main-pad"), MAIN_KEYS);

/** Updates labels that depend on UI state: inverse trig and the angle unit. */
function refreshKeys() {
  for (const { el, def } of builtKeys) {
    if (def.inverse) {
      el.textContent = inverse ? def.inverse.label : def.label;
      el.setAttribute("aria-label", inverse ? def.inverse.aria : def.aria);
    }
    if (def.ui === "inv") el.setAttribute("aria-pressed", String(inverse));
    if (def.ui === "angle") {
      el.textContent = state.angle === "deg" ? "DEG" : "RAD";
      el.setAttribute("aria-label", `Angle unit: ${state.angle === "deg" ? "degrees" : "radians"}. Tap to switch.`);
    }
  }
}

/* Rendering --------------------------------------------------------------- */

const PLAIN_NUMBER = /^-?[\d.]*$/;

function resultSize(text) {
  if (text.length > 18) return "xs";
  if (text.length > 13) return "s";
  if (text.length > 9) return "m";
  return "l";
}

function render() {
  let top = "";
  let main;
  let isError = false;
  if (state.error) {
    top = toDisplay(state.expression);
    main = state.error;
    isError = true;
  } else if (state.justEvaluated) {
    top = `${toDisplay(state.previous)} =`;
    main = toDisplay(state.expression);
  } else if (PLAIN_NUMBER.test(state.expression)) {
    main = state.expression || "0";
  } else {
    top = toDisplay(state.expression);
    main = preview(state) ?? "";
  }
  expressionEl.textContent = top;
  expressionEl.scrollLeft = expressionEl.scrollWidth;
  resultEl.textContent = main || " ";
  resultEl.dataset.size = isError ? "error" : resultSize(main);
  resultEl.classList.toggle("is-error", isError);

  angleBadge.textContent = state.angle === "deg" ? "DEG" : "RAD";
  memoryBadge.hidden = state.memory === 0;
  for (const { el, def } of builtKeys) {
    if (def.label === "MR" || def.label === "MC") el.classList.toggle("has-memory", state.memory !== 0);
  }
  refreshKeys();
}

function renderHistory() {
  historyList.replaceChildren(
    ...state.history.map((entry) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "history__entry";
      button.dataset.result = entry.result;
      const expression = document.createElement("span");
      expression.className = "history__expression";
      expression.textContent = `${toDisplay(entry.expression)} =`;
      const result = document.createElement("span");
      result.className = "history__result";
      result.textContent = toDisplay(entry.result);
      button.append(expression, result);
      item.append(button);
      return item;
    }),
  );
  historyEmpty.hidden = state.history.length > 0;
}

function persist() {
  saveState({
    angle: state.angle,
    memory: state.memory,
    ans: state.ans,
    history: state.history,
    scientific: scientificOpen,
  });
}

/* Actions ----------------------------------------------------------------- */

function dispatch(action) {
  const before = state;
  for (const step of Array.isArray(action) ? action : [action]) state = reduce(state, step);
  render();
  if (
    state.history !== before.history ||
    state.memory !== before.memory ||
    state.angle !== before.angle ||
    state.ans !== before.ans
  )
    persist();
}

/** Text that represents the current answer, for copying. */
function answerText() {
  if (state.error) return "";
  if (state.justEvaluated || PLAIN_NUMBER.test(state.expression)) return state.expression;
  const value = currentValue(state);
  return value === null ? "" : (preview(state) ?? "");
}

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.hidden = true), 1600);
}

async function copyAnswer() {
  const text = answerText();
  if (text === "") return;
  try {
    await navigator.clipboard.writeText(text);
    showToast("Copied");
  } catch {
    showToast("Copy is not available here");
  }
}

for (const container of [$("#scientific-pad"), $("#memory-pad"), $("#main-pad")]) {
  container.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button.key") : null;
    const entry = builtKeys.find((key) => key.el === button);
    if (!entry) return;
    const { def } = entry;
    if (def.ui === "inv") {
      inverse = !inverse;
      refreshKeys();
    } else if (def.ui === "angle") {
      dispatch({ type: "angle", value: state.angle === "deg" ? "rad" : "deg" });
    } else if (def.action) {
      dispatch(inverse && def.inverse ? def.inverse.action : def.action);
    }
  });
}

$("#delete").addEventListener("click", () => dispatch({ type: "delete" }));
resultEl.addEventListener("click", copyAnswer);

/* Keyboard and paste -------------------------------------------------------- */

document.addEventListener("keydown", (event) => {
  if (historyDialog.open || document.querySelector("dialog[open]")) return;
  if (event.ctrlKey || event.metaKey) {
    if (event.key.toLowerCase() === "c" && !window.getSelection()?.toString()) {
      event.preventDefault();
      copyAnswer();
    }
    return;
  }
  if (event.altKey) return;
  const action = actionForKey(event.key);
  if (!action) return;
  event.preventDefault(); // also stops Enter from re-triggering a focused button
  dispatch(action);
});

document.addEventListener("paste", (event) => {
  const text = event.clipboardData?.getData("text") ?? "";
  const actions = actionsForText(text);
  if (actions.length === 0) return;
  event.preventDefault();
  dispatch(actions);
});

/* History --------------------------------------------------------------------- */

$("#history-button").addEventListener("click", () => {
  renderHistory();
  historyDialog.showModal();
});

historyList.addEventListener("click", (event) => {
  const entry = event.target instanceof Element ? event.target.closest("button[data-result]") : null;
  if (!(entry instanceof HTMLElement) || entry.dataset.result === undefined) return;
  dispatch({ type: "recall", text: entry.dataset.result });
  historyDialog.close();
});

$("#history-clear").addEventListener("click", () => {
  dispatch({ type: "clear-history" });
  renderHistory();
});

// Clicking the backdrop (outside the panel) closes any dialog.
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}

/* Scientific keys (narrow screens) -------------------------------------------- */

function applyScientific() {
  calculator.dataset.scientific = scientificOpen ? "open" : "closed";
  scientificToggle.setAttribute("aria-pressed", String(scientificOpen));
}

scientificToggle.addEventListener("click", () => {
  scientificOpen = !scientificOpen;
  applyScientific();
  persist();
});

/* Theme ----------------------------------------------------------------------- */

function applyTheme(theme) {
  root.dataset.theme = theme;
  themeSwitch.setAttribute("aria-checked", String(theme === "dark"));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#252d44" : "#e6e6e6");
}

applyTheme(root.dataset.theme === "dark" ? "dark" : "light");
themeSwitch.addEventListener("click", () => {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  saveTheme(next);
});

/* Start ----------------------------------------------------------------------- */

applyScientific();
render();
initPwa({
  installButton: /** @type {HTMLButtonElement} */ ($("#install-button")),
  iosHint: /** @type {HTMLDialogElement} */ ($("#ios-hint")),
  updateBanner: $("#update-banner"),
  updateButton: /** @type {HTMLButtonElement} */ ($("#update-button")),
});
