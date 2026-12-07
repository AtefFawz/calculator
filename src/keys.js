/**
 * Declarative key layout. `main.js` turns these definitions into buttons, so adding a key is one line here.
 * An `action` is a calculator action, or an array of actions pressed in sequence. `ui` keys change the interface only.
 */

const digit = (value) => ({ type: "digit", value });
const operator = (value) => ({ type: "operator", value });
const func = (name) => ({ type: "func", name });

/** @typedef {{ label: string, aria: string, action?: object | object[], ui?: "inv" | "angle", variant?: string, inverse?: { label: string, aria: string, action: object } }} KeyDef */

/** @type {KeyDef[]} Memory row above the main keypad. */
export const MEMORY_KEYS = [
  { label: "MC", aria: "Memory clear", action: { type: "memory", op: "clear" }, variant: "memory" },
  { label: "MR", aria: "Memory recall", action: { type: "memory", op: "recall" }, variant: "memory" },
  { label: "M+", aria: "Add to memory", action: { type: "memory", op: "add" }, variant: "memory" },
  { label: "M−", aria: "Subtract from memory", action: { type: "memory", op: "subtract" }, variant: "memory" },
];

/** @type {KeyDef[]} Scientific keys, five per row. */
export const SCIENTIFIC_KEYS = [
  { label: "INV", aria: "Inverse trigonometric functions", ui: "inv", variant: "toggle" },
  { label: "DEG", aria: "Angle unit: degrees", ui: "angle", variant: "toggle" },
  { label: "π", aria: "Pi", action: { type: "const", name: "pi" }, variant: "sci" },
  { label: "e", aria: "Euler's number", action: { type: "const", name: "e" }, variant: "sci" },
  { label: "Ans", aria: "Previous answer", action: { type: "const", name: "ans" }, variant: "sci" },

  {
    label: "sin",
    aria: "Sine",
    action: func("sin"),
    inverse: { label: "sin⁻¹", aria: "Inverse sine", action: func("asin") },
    variant: "sci",
  },
  {
    label: "cos",
    aria: "Cosine",
    action: func("cos"),
    inverse: { label: "cos⁻¹", aria: "Inverse cosine", action: func("acos") },
    variant: "sci",
  },
  {
    label: "tan",
    aria: "Tangent",
    action: func("tan"),
    inverse: { label: "tan⁻¹", aria: "Inverse tangent", action: func("atan") },
    variant: "sci",
  },
  { label: "ln", aria: "Natural logarithm", action: func("ln"), variant: "sci" },
  { label: "log", aria: "Base 10 logarithm", action: func("log"), variant: "sci" },

  { label: "√", aria: "Square root", action: func("sqrt"), variant: "sci" },
  { label: "∛", aria: "Cube root", action: func("cbrt"), variant: "sci" },
  { label: "xʸ", aria: "Power", action: operator("^"), variant: "sci" },
  { label: "x²", aria: "Square", action: { type: "suffix", text: "^2" }, variant: "sci" },
  { label: "x³", aria: "Cube", action: { type: "suffix", text: "^3" }, variant: "sci" },

  { label: "x!", aria: "Factorial", action: { type: "postfix", value: "!" }, variant: "sci" },
  { label: "|x|", aria: "Absolute value", action: func("abs"), variant: "sci" },
  { label: "eˣ", aria: "e to the power", action: func("exp"), variant: "sci" },
  {
    label: "10ˣ",
    aria: "10 to the power",
    action: [digit("1"), digit("0"), operator("^"), { type: "open" }],
    variant: "sci",
  },
  { label: "x⁻¹", aria: "Reciprocal", action: { type: "suffix", text: "^(-1)" }, variant: "sci" },
];

/** @type {KeyDef[]} Main keypad, four per row. */
export const MAIN_KEYS = [
  { label: "AC", aria: "All clear", action: { type: "clear" }, variant: "secondary" },
  { label: "(", aria: "Open bracket", action: { type: "open" }, variant: "operator" },
  { label: ")", aria: "Close bracket", action: { type: "close" }, variant: "operator" },
  { label: "÷", aria: "Divide", action: operator("/"), variant: "operator" },

  { label: "7", aria: "7", action: digit("7") },
  { label: "8", aria: "8", action: digit("8") },
  { label: "9", aria: "9", action: digit("9") },
  { label: "×", aria: "Multiply", action: operator("*"), variant: "operator" },

  { label: "4", aria: "4", action: digit("4") },
  { label: "5", aria: "5", action: digit("5") },
  { label: "6", aria: "6", action: digit("6") },
  { label: "−", aria: "Minus", action: operator("-"), variant: "operator" },

  { label: "1", aria: "1", action: digit("1") },
  { label: "2", aria: "2", action: digit("2") },
  { label: "3", aria: "3", action: digit("3") },
  { label: "+", aria: "Plus", action: operator("+"), variant: "operator" },

  { label: "0", aria: "0", action: digit("0") },
  { label: ".", aria: "Decimal point", action: { type: "dot" } },
  { label: "%", aria: "Percent", action: { type: "postfix", value: "%" }, variant: "operator" },
  { label: "=", aria: "Equals", action: { type: "equals" }, variant: "accent" },
];

const KEY_ACTIONS = {
  "(": { type: "open" },
  ")": { type: "close" },
  ".": { type: "dot" },
  ",": { type: "dot" },
  "+": operator("+"),
  "-": operator("-"),
  "*": operator("*"),
  "/": operator("/"),
  "^": operator("^"),
  "!": { type: "postfix", value: "!" },
  "%": { type: "postfix", value: "%" },
  π: { type: "const", name: "pi" },
  p: { type: "const", name: "pi" },
  e: { type: "const", name: "e" },
  "=": { type: "equals" },
  Enter: { type: "equals" },
  Backspace: { type: "delete" },
  Escape: { type: "clear" },
  Delete: { type: "clear" },
};

/** Maps a `KeyboardEvent.key` to a calculator action, or `null` when the key is not used. */
export function actionForKey(key) {
  if (key.length === 1 && key >= "0" && key <= "9") return digit(key);
  return KEY_ACTIONS[key] ?? null;
}

const PASTE_ALIASES = { "×": "*", "÷": "/", "−": "-", "–": "-", x: "*" };
const PASTE_KEYS = new Set(["+", "-", "*", "/", "^", "(", ")", ".", "!", "%", "π", "e"]);
const PASTE_TOKEN = /asin|acos|atan|sin|cos|tan|sqrt|cbrt|abs|exp|ln|log|ans|pi|[\s\S]/g;

/** Converts pasted text ("2×(3+4)", "sin(30)+5") into actions; unknown characters are skipped. */
export function actionsForText(text) {
  const actions = [];
  let afterFunction = false;
  for (const token of text.toLowerCase().match(PASTE_TOKEN) ?? []) {
    const wasAfterFunction = afterFunction;
    afterFunction = false;
    if (token === "ans" || token === "pi") {
      actions.push({ type: "const", name: token });
    } else if (token.length > 1) {
      actions.push(func(token)); // a function action already opens its bracket
      afterFunction = true;
    } else if (token === "(" && wasAfterFunction) {
      continue;
    } else {
      const key = PASTE_ALIASES[token] ?? token;
      const action = key >= "0" && key <= "9" ? digit(key) : PASTE_KEYS.has(key) ? KEY_ACTIONS[key] : null;
      if (action) actions.push(action);
    }
  }
  return actions;
}
