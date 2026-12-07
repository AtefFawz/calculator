/**
 * Math engine: tokenizer, recursive-descent parser and number formatting.
 * No DOM, no globals and no `eval`, so every rule is unit-testable.
 *
 * Grammar (lowest to highest precedence):
 *   expression := term (("+" | "-") term)*
 *   term       := unary (("*" | "/") unary | implicit power)*      implicit: 2π, 3(4), 2sin(30)
 *   unary      := ("-" | "+") unary | power
 *   power      := postfix ("^" unary)?                             right-associative
 *   postfix    := primary ("!" | "%")*
 *   primary    := number | constant | function "(" expression ")" | "(" expression ")"
 */

export const FUNCTION_NAMES = Object.freeze([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "ln",
  "log",
  "sqrt",
  "cbrt",
  "abs",
  "exp",
]);

export const ERRORS = Object.freeze({
  syntax: "Invalid expression",
  divideByZero: "Can't divide by zero",
  domain: "Result is undefined",
  overflow: "Result is too large",
});

const MAX_SIGNIFICANT_DIGITS = 12;
const MAX_FACTORIAL = 170;

/** Thrown for any evaluation failure; `message` is safe to show to the user. */
export class CalcError extends Error {
  constructor(message) {
    super(message);
    this.name = "CalcError";
  }
}

const isDigit = (ch) => ch >= "0" && ch <= "9";
const isLetter = (ch) => ch >= "a" && ch <= "z";

/** Removes binary floating-point noise from intermediate results (0.1 + 0.2 -> 0.3). */
const clean = (x) => (Number.isFinite(x) ? Number(x.toPrecision(15)) : x);

/** Rounds a final result for display. */
export function normalize(value) {
  const rounded = Number(value.toPrecision(MAX_SIGNIFICANT_DIGITS));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Plain decimal string for a result; exponent notation only when JavaScript needs it. */
export function formatNumber(value) {
  return String(normalize(value));
}

/** @typedef {{ type: "num" | "const" | "func" | "op", value: string | number }} Token */

/** @param {string} source @returns {Token[]} */
export function tokenize(source) {
  const tokens = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i] ?? "";
    if (ch === " ") {
      i += 1;
    } else if (isDigit(ch) || ch === ".") {
      const start = i;
      while (isDigit(source[i] ?? "") || source[i] === ".") i += 1;
      const text = source.slice(start, i);
      if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) throw new CalcError(ERRORS.syntax);
      tokens.push({ type: "num", value: Number(text) });
    } else if ("+-*/^()!%".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
    } else if (ch === "π") {
      tokens.push({ type: "const", value: "pi" });
      i += 1;
    } else if (isLetter(ch)) {
      const start = i;
      while (isLetter(source[i] ?? "")) i += 1;
      const name = source.slice(start, i);
      if (name === "e" || name === "pi" || name === "ans") tokens.push({ type: "const", value: name });
      else if (FUNCTION_NAMES.includes(name)) tokens.push({ type: "func", value: name });
      else throw new CalcError(ERRORS.syntax);
    } else {
      throw new CalcError(ERRORS.syntax);
    }
  }
  return tokens;
}

function factorial(n) {
  if (!Number.isInteger(n) || n < 0) throw new CalcError(ERRORS.domain);
  if (n > MAX_FACTORIAL) throw new CalcError(ERRORS.overflow);
  let result = 1;
  for (let k = 2; k <= n; k += 1) result *= k;
  return result;
}

/** Tiny trigonometric results (sin 180°, cos 90°) are floating-point noise, not real values. */
const snapToZero = (x) => (Math.abs(x) < 1e-12 ? 0 : x);

function createFunctions(angle) {
  const degrees = angle === "deg";
  const toRadians = (x) => (degrees ? (x * Math.PI) / 180 : x);
  const fromRadians = (x) => (degrees ? (x * 180) / Math.PI : x);
  const requireRange = (x, min, max) => {
    if (x < min || x > max) throw new CalcError(ERRORS.domain);
    return x;
  };
  return {
    sin: (x) => snapToZero(Math.sin(toRadians(x))),
    cos: (x) => snapToZero(Math.cos(toRadians(x))),
    tan: (x) => {
      if (degrees && (((x % 180) + 180) % 180 === 90 || x % 180 === -90)) throw new CalcError(ERRORS.domain);
      return snapToZero(Math.tan(toRadians(x)));
    },
    asin: (x) => fromRadians(Math.asin(requireRange(x, -1, 1))),
    acos: (x) => fromRadians(Math.acos(requireRange(x, -1, 1))),
    atan: (x) => fromRadians(Math.atan(x)),
    ln: (x) => {
      if (x <= 0) throw new CalcError(ERRORS.domain);
      return Math.log(x);
    },
    log: (x) => {
      if (x <= 0) throw new CalcError(ERRORS.domain);
      return Math.log10(x);
    },
    sqrt: (x) => {
      if (x < 0) throw new CalcError(ERRORS.domain);
      return Math.sqrt(x);
    },
    cbrt: Math.cbrt,
    abs: Math.abs,
    exp: Math.exp,
  };
}

/**
 * @typedef {object} EvaluateOptions
 * @property {"deg" | "rad"} [angle]   Angle unit for trigonometric functions (default "deg").
 * @property {number | null} [ans]     Value of the `ans` constant.
 * @property {boolean} [autoClose]     Accept missing closing parentheses at the end of input.
 */

/**
 * Evaluates an expression.
 * @param {string} source
 * @param {EvaluateOptions} [options]
 * @returns {number} a finite number
 * @throws {CalcError} for malformed input, domain errors, division by zero and overflow
 */
export function evaluate(source, { angle = "deg", ans = null, autoClose = false } = {}) {
  const tokens = tokenize(source);
  const functions = createFunctions(angle);
  let pos = 0;

  const peek = () => tokens[pos];
  const isOp = (token, ...ops) => token?.type === "op" && ops.includes(String(token.value));
  const startsOperand = (token) =>
    token !== undefined &&
    (token.type === "num" || token.type === "const" || token.type === "func" || isOp(token, "("));

  function expectClose() {
    if (isOp(peek(), ")")) pos += 1;
    else if (!(autoClose && peek() === undefined)) throw new CalcError(ERRORS.syntax);
  }

  function primary() {
    const token = tokens[pos++];
    if (token === undefined) throw new CalcError(ERRORS.syntax);
    if (token.type === "num") return Number(token.value);
    if (token.type === "const") {
      if (token.value === "pi") return Math.PI;
      if (token.value === "e") return Math.E;
      if (ans === null) throw new CalcError(ERRORS.syntax);
      return ans;
    }
    if (token.type === "func") {
      if (!isOp(peek(), "(")) throw new CalcError(ERRORS.syntax);
      pos += 1;
      const argument = expression().value;
      expectClose();
      const fn = functions[/** @type {keyof typeof functions} */ (token.value)];
      return clean(fn(argument));
    }
    if (isOp(token, "(")) {
      const inner = expression().value;
      expectClose();
      return inner;
    }
    throw new CalcError(ERRORS.syntax);
  }

  /** @returns {{ value: number, percent: boolean }} `percent` marks a bare `n%` (used by `a + n%`). */
  function postfix() {
    let value = primary();
    let percent = false;
    while (isOp(peek(), "!", "%")) {
      if (tokens[pos++]?.value === "!") {
        value = factorial(value);
        percent = false;
      } else {
        value = clean(value / 100);
        percent = true;
      }
    }
    return { value, percent };
  }

  function power() {
    const base = postfix();
    if (!isOp(peek(), "^")) return base;
    pos += 1;
    const exponent = unary().value;
    const value = clean(Math.pow(base.value, exponent));
    if (Number.isNaN(value)) throw new CalcError(ERRORS.domain);
    if (!Number.isFinite(value)) throw new CalcError(base.value === 0 ? ERRORS.divideByZero : ERRORS.overflow);
    return { value, percent: false };
  }

  function unary() {
    if (isOp(peek(), "-")) {
      pos += 1;
      const operand = unary();
      return { value: -operand.value, percent: operand.percent };
    }
    if (isOp(peek(), "+")) {
      pos += 1;
      return unary();
    }
    return power();
  }

  function term() {
    let left = unary();
    for (;;) {
      const next = peek();
      if (isOp(next, "*", "/")) {
        pos += 1;
        const right = unary();
        if (next?.value === "/" && right.value === 0) throw new CalcError(ERRORS.divideByZero);
        left = {
          value: clean(next?.value === "*" ? left.value * right.value : left.value / right.value),
          percent: false,
        };
      } else if (startsOperand(next)) {
        left = { value: clean(left.value * power().value), percent: false }; // implicit multiplication
      } else {
        return left;
      }
    }
  }

  function expression() {
    let left = term().value;
    while (isOp(peek(), "+", "-")) {
      const op = tokens[pos++]?.value;
      const right = term();
      // "100 + 10%" means 100 + 10 % of 100, as on a handheld calculator.
      const operand = right.percent ? left * right.value : right.value;
      left = clean(op === "+" ? left + operand : left - operand);
    }
    return { value: left };
  }

  const result = expression().value;
  if (pos !== tokens.length) throw new CalcError(ERRORS.syntax);
  if (Number.isNaN(result)) throw new CalcError(ERRORS.domain);
  if (!Number.isFinite(result)) throw new CalcError(ERRORS.overflow);
  return result;
}

/**
 * Evaluates what the user has typed so far: dangling operators are dropped and open parentheses are closed.
 * @param {string} source
 * @param {EvaluateOptions} [options]
 */
export function evaluateLenient(source, options = {}) {
  return evaluate(source.replace(/[+\-*/^]+$/, ""), { ...options, autoClose: true });
}

const DISPLAY_NAMES = { asin: "sin⁻¹", acos: "cos⁻¹", atan: "tan⁻¹", sqrt: "√", cbrt: "∛", ans: "Ans", pi: "π" };

/** Converts the canonical ASCII expression into typographic form for display only. */
export function toDisplay(expression) {
  return expression
    .replace(/[a-z]+/g, (name) => DISPLAY_NAMES[/** @type {keyof typeof DISPLAY_NAMES} */ (name)] ?? name)
    .replace(/\*/g, "×")
    .replace(/\//g, "÷")
    .replace(/-/g, "−");
}
