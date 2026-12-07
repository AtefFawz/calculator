/**
 * Calculator state machine. `reduce(state, action)` is pure: it decides what each key press does to the
 * expression being typed, and delegates the maths to `engine.js`.
 */
import {
  CalcError,
  ERRORS,
  FUNCTION_NAMES,
  evaluate,
  evaluateLenient,
  formatNumber,
  normalize,
} from "./engine.js";

export const MAX_LENGTH = 80;
export const MAX_HISTORY = 50;

/**
 * @typedef {object} HistoryEntry
 * @property {string} expression canonical (ASCII) expression
 * @property {string} result     formatted result
 */

/**
 * @typedef {object} CalcState
 * @property {string} expression      canonical expression being edited
 * @property {string} previous        expression that produced the current result ("" until `=` is pressed)
 * @property {boolean} justEvaluated  the expression holds a result; typing a number starts a new one
 * @property {string | null} error    message to show instead of a result
 * @property {number | null} ans      last result, available as `ans`
 * @property {"deg" | "rad"} angle
 * @property {number} memory
 * @property {HistoryEntry[]} history newest first
 */

/**
 * @typedef {{ type: "digit", value: string } | { type: "dot" } | { type: "operator", value: "+" | "-" | "*" | "/" | "^" }
 *   | { type: "open" } | { type: "close" } | { type: "func", name: string } | { type: "const", name: "pi" | "e" | "ans" }
 *   | { type: "postfix", value: "!" | "%" } | { type: "suffix", text: string } | { type: "recall", text: string }
 *   | { type: "equals" } | { type: "delete" } | { type: "clear" } | { type: "angle", value: "deg" | "rad" }
 *   | { type: "memory", op: "add" | "subtract" | "recall" | "clear" } | { type: "clear-history" }} Action
 */

/** @param {Partial<CalcState>} [overrides] @returns {CalcState} */
export function createState(overrides = {}) {
  return {
    expression: "",
    previous: "",
    justEvaluated: false,
    error: null,
    ans: null,
    angle: "deg",
    memory: 0,
    history: [],
    ...overrides,
  };
}

const FUNCTION_OPEN = new RegExp(`(${FUNCTION_NAMES.join("|")})\\($`);
const OPERAND_END = /[\d)!%πes]$/; // a digit, ")", postfix sign, π, e or "ans"
const LETTER_END = /[a-z]$/;
const DISPLAY_CONST = { pi: "π", e: "e", ans: "ans" };

/** The number being typed: the run of digits and dots at the end of the expression. */
const currentNumber = (expression) => /[\d.]*$/.exec(expression)?.[0] ?? "";

/** After an error or a result, typing starts from a clean expression (operators and postfix signs continue it). */
function base(state, { continueResult = false } = {}) {
  if (state.error) return state.expression;
  if (state.justEvaluated && !continueResult) return "";
  return state.expression;
}

/** Appends text, resetting the transient flags. Ignores input that would exceed the length limit. */
function append(state, from, text) {
  if ((from + text).length > MAX_LENGTH) return state;
  return {
    ...state,
    expression: from + text,
    previous: state.justEvaluated ? "" : state.previous,
    justEvaluated: false,
    error: null,
  };
}

function openDepth(expression) {
  let depth = 0;
  for (const ch of expression) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
  }
  return depth;
}

function inputDigit(state, digit) {
  const from = base(state);
  const current = currentNumber(from);
  // "0" followed by a digit replaces the zero; "0" followed by "0" stays a single zero.
  if (current === "0") return append(state, from.slice(0, -1), digit);
  const glue = current === "" && OPERAND_END.test(from) ? "*" : "";
  return append(state, from, glue + digit);
}

function inputDot(state) {
  const from = base(state);
  const current = currentNumber(from);
  if (current.includes(".")) return state;
  if (current !== "") return append(state, from, ".");
  return append(state, from, `${OPERAND_END.test(from) ? "*" : ""}0.`);
}

function inputOperator(state, op) {
  if (state.error) return state;
  const from = base(state, { continueResult: true });
  const last = from.at(-1) ?? "";
  const atStart = from === "" || last === "(";
  if (atStart) return op === "-" ? append(state, from, "-") : state;
  if ("+-*/^".includes(last)) {
    // "2*" then "-" starts a negative operand; any other operator replaces the previous one.
    const beforeLast = from.at(-2) ?? "";
    const startsNegative = op === "-" && last !== "-" && last !== "+";
    if (startsNegative) return append(state, from, op);
    const trimmed = "+-*/^".includes(beforeLast)
      ? from.slice(0, -2)
      : from.slice(0, -1);
    if (trimmed === "" || trimmed.endsWith("("))
      return op === "-" ? append(state, trimmed, "-") : state;
    return append(state, trimmed, op);
  }
  return append(state, from, op);
}

function inputOpen(state) {
  return append(state, base(state), "(");
}

function inputClose(state) {
  const from = base(state, { continueResult: true });
  if (openDepth(from) <= 0 || !OPERAND_END.test(from)) return state;
  return append(state, from, ")");
}

function inputFunction(state, name) {
  if (!FUNCTION_NAMES.includes(name)) return state;
  // Applying a function right after "=" wraps the result: 9 = then √ gives √(9).
  if (state.justEvaluated && !state.error)
    return append(state, "", `${name}(${state.expression})`);
  const from = base(state);
  return append(state, from, `${LETTER_END.test(from) ? "*" : ""}${name}(`);
}

function inputConstant(state, name) {
  if (name === "ans" && state.ans === null) return state;
  const from = base(state);
  return append(
    state,
    from,
    `${LETTER_END.test(from) ? "*" : ""}${DISPLAY_CONST[name]}`,
  );
}

function inputPostfix(state, sign) {
  if (state.error) return state;
  const from = base(state, { continueResult: true });
  if (!OPERAND_END.test(from)) return state;
  return append(state, from, sign);
}

function inputSuffix(state, text) {
  if (state.error) return state;
  const from = base(state, { continueResult: true });
  if (!OPERAND_END.test(from)) return state;
  return append(state, from, text);
}

/** Inserts a stored number (memory, history). Negative numbers are parenthesised so they stay one operand. */
function recall(state, text) {
  const from = base(state);
  const operand = text.startsWith("-") ? `(${text})` : text;
  return append(state, from, `${OPERAND_END.test(from) ? "*" : ""}${operand}`);
}

function engineOptions(state) {
  return { angle: state.angle, ans: state.ans };
}

/** Value of what is typed, or the last result; `null` when it cannot be evaluated yet. */
export function currentValue(state) {
  if (state.expression === "" || state.error) return null;
  try {
    return evaluateLenient(state.expression, engineOptions(state));
  } catch {
    return null;
  }
}

/** Live result shown while typing; `null` when the expression is already a plain number or incomplete. */
export function preview(state) {
  if (state.error || state.justEvaluated || /^-?[\d.]*$/.test(state.expression))
    return null;
  const value = currentValue(state);
  return value === null ? null : formatNumber(value);
}

function calculate(state) {
  if (state.error || state.justEvaluated || state.expression === "")
    return state;
  const source = state.expression.replace(/[+\-*/^]+$/, "");
  if (/^-?[\d.]*$/.test(source)) return state; // a plain number needs no calculation
  try {
    const value = evaluate(source, {
      ...engineOptions(state),
      autoClose: true,
    });
    const result = formatNumber(value);
    const closed = source + ")".repeat(Math.max(0, openDepth(source)));
    return {
      ...state,
      expression: result,
      previous: closed,
      justEvaluated: true,
      error: null,
      ans: normalize(value),
      history: [{ expression: closed, result }, ...state.history].slice(
        0,
        MAX_HISTORY,
      ),
    };
  } catch (error) {
    return {
      ...state,
      error: error instanceof CalcError ? error.message : ERRORS.syntax,
    };
  }
}

function backspace(state) {
  if (state.justEvaluated)
    return {
      ...state,
      expression: "",
      previous: "",
      justEvaluated: false,
      error: null,
    };
  const { expression } = state;
  const fn = FUNCTION_OPEN.exec(expression);
  let cut = 1;
  if (fn) cut = fn[0].length;
  else if (expression.endsWith("ans")) cut = 3;
  return { ...state, expression: expression.slice(0, -cut), error: null };
}

function memory(state, op) {
  if (op === "clear") return { ...state, memory: 0 };
  if (op === "recall") return recall(state, formatNumber(state.memory));
  const value = state.justEvaluated ? state.ans : currentValue(state);
  if (value === null) return state;
  return {
    ...state,
    memory: normalize(
      op === "add" ? state.memory + value : state.memory - value,
    ),
  };
}

/**
 * @param {CalcState} state
 * @param {Action} action
 * @returns {CalcState}
 */
export function reduce(state, action) {
  switch (action.type) {
    case "digit":
      return inputDigit(state, action.value);
    case "dot":
      return inputDot(state);
    case "operator":
      return inputOperator(state, action.value);
    case "open":
      return inputOpen(state);
    case "close":
      return inputClose(state);
    case "func":
      return inputFunction(state, action.name);
    case "const":
      return inputConstant(state, action.name);
    case "postfix":
      return inputPostfix(state, action.value);
    case "suffix":
      return inputSuffix(state, action.text);
    case "recall":
      return recall(state, action.text);
    case "equals":
      return calculate(state);
    case "delete":
      return backspace(state);
    case "clear":
      return {
        ...state,
        expression: "",
        previous: "",
        justEvaluated: false,
        error: null,
      };
    case "angle":
      return { ...state, angle: action.value };
    case "memory":
      return memory(state, action.op);
    case "clear-history":
      return { ...state, history: [] };
    default:
      return state;
  }
}
