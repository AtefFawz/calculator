/** Safe, validated persistence. Storage can be unavailable (private mode) or tampered with, so nothing here may throw. */
import { MAX_HISTORY } from "./calculator.js";

const STATE_KEY = "calculator:v2";
const THEME_KEY = "calculator:theme";

const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable or full: the app keeps working for this visit */
  }
}

/**
 * @typedef {object} Persisted
 * @property {"deg" | "rad"} angle
 * @property {number} memory
 * @property {number | null} ans
 * @property {import("./calculator.js").HistoryEntry[]} history
 * @property {boolean} scientific whether the scientific keys are open on narrow screens
 */

/** @returns {Persisted} */
export function loadState() {
  const defaults = { angle: "deg", memory: 0, ans: null, history: [], scientific: false };
  try {
    const data = JSON.parse(read(STATE_KEY) ?? "null");
    if (typeof data !== "object" || data === null) return defaults;
    return {
      angle: data.angle === "rad" ? "rad" : "deg",
      memory: isFiniteNumber(data.memory) ? data.memory : 0,
      ans: isFiniteNumber(data.ans) ? data.ans : null,
      scientific: data.scientific === true,
      history: Array.isArray(data.history)
        ? data.history
            .filter((entry) => typeof entry?.expression === "string" && typeof entry?.result === "string")
            .slice(0, MAX_HISTORY)
            .map(({ expression, result }) => ({ expression, result }))
        : [],
    };
  } catch {
    return defaults;
  }
}

/** @param {Persisted} data */
export function saveState(data) {
  write(STATE_KEY, JSON.stringify(data));
}

export const saveTheme = (theme) => write(THEME_KEY, theme);
