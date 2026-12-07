import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_HISTORY,
  MAX_LENGTH,
  createState,
  currentValue,
  preview,
  reduce,
} from "../src/calculator.js";

const KEYS = {
  "(": { type: "open" },
  ")": { type: "close" },
  ".": { type: "dot" },
  "=": { type: "equals" },
  "<": { type: "delete" },
  C: { type: "clear" },
  "!": { type: "postfix", value: "!" },
  "%": { type: "postfix", value: "%" },
  π: { type: "const", name: "pi" },
  E: { type: "const", name: "e" },
  A: { type: "const", name: "ans" },
};

/** Presses a string of keys: digits, + - * / ^ and the aliases above. Functions are {f:name}. */
function press(keys, state = createState()) {
  for (const key of Array.isArray(keys) ? keys : [...keys]) {
    let action = KEYS[key];
    if (typeof key === "object") action = { type: "func", name: key.f };
    else if (!action && /\d/.test(key)) action = { type: "digit", value: key };
    else if (!action) action = { type: "operator", value: key };
    state = reduce(state, action);
  }
  return state;
}

const fn = (name) => ({ f: name });

describe("number entry", () => {
  it("allows one dot per number", () => {
    assert.equal(press("1.2.3").expression, "1.23");
    assert.equal(press("1.5+2.5.1").expression, "1.5+2.51");
  });
  it("prefixes a bare dot with zero", () => {
    assert.equal(press(".5").expression, "0.5");
    assert.equal(press("3+.5").expression, "3+0.5");
  });
  it("collapses leading zeros but keeps decimals", () => {
    assert.equal(press("007").expression, "7");
    assert.equal(press("0.07").expression, "0.07");
    assert.equal(press("0").expression, "0");
    assert.equal(press("00").expression, "0");
  });
  it("caps the expression length", () => {
    assert.equal(
      press("1".repeat(MAX_LENGTH + 20)).expression.length,
      MAX_LENGTH,
    );
  });
  it("multiplies implicitly when a number follows a closing bracket or constant", () => {
    assert.equal(press("(2)3").expression, "(2)*3");
    assert.equal(press(["π", "2"]).expression, "π*2");
  });
});

describe("operators", () => {
  it("replaces a trailing operator", () => {
    assert.equal(press("5+*").expression, "5*");
    assert.equal(press("5*-+").expression, "5+");
  });
  it("allows a negative operand after an operator", () => {
    assert.equal(press("2*-3=").expression, "-6");
  });
  it("starts a negative number from empty input and after an open bracket", () => {
    assert.equal(press("-5+2=").expression, "-3");
    assert.equal(press("(-5)").expression, "(-5)");
  });
  it("ignores operators with nothing to apply to", () => {
    assert.equal(press("*5").expression, "5");
    assert.equal(press("(*5").expression, "(5");
  });
});

describe("brackets", () => {
  it("only closes brackets that are open and complete", () => {
    assert.equal(press(")").expression, "");
    assert.equal(press("(2+)").expression, "(2+");
    assert.equal(press("(2)").expression, "(2)");
    assert.equal(press("(2))").expression, "(2)");
  });
  it("auto-closes open brackets when calculating", () => {
    const state = press("2*(3+4=");
    assert.equal(state.expression, "14");
    assert.equal(state.previous, "2*(3+4)");
  });
});

describe("functions and constants", () => {
  it("opens a function call and deletes it as one unit", () => {
    const state = press([fn("sin"), "3", "0"]);
    assert.equal(state.expression, "sin(30");
    assert.equal(press([fn("asin"), "<"]).expression, "");
  });
  it("separates a constant from a following function", () => {
    assert.equal(press(["E", fn("sin")]).expression, "e*sin(");
  });
  it("wraps a result when a function is applied after =", () => {
    assert.equal(press(["9", "+", "7", "=", fn("sqrt"), "="]).expression, "4");
  });
  it("ignores ans until there is a result", () => {
    assert.equal(press("A").expression, "");
    assert.equal(press("2+3=CA+A=").expression, "10");
  });
  it("applies postfix signs only after an operand", () => {
    assert.equal(press("!").expression, "");
    assert.equal(press("5!").expression, "5!");
    assert.equal(press("50%").expression, "50%");
    assert.equal(press("100+10%=").expression, "110");
  });
});

describe("calculating", () => {
  it("calculates and keeps the expression in history", () => {
    const state = press("12+30=");
    assert.equal(state.expression, "42");
    assert.equal(state.previous, "12+30");
    assert.equal(state.ans, 42);
    assert.deepEqual(state.history, [{ expression: "12+30", result: "42" }]);
  });
  it("does not record plain numbers", () => {
    assert.equal(press("5=").history.length, 0);
  });
  it("continues from a result when an operator is pressed, and restarts on a digit", () => {
    assert.equal(press("2+3=*4=").expression, "20");
    assert.equal(press("2+3=7").expression, "7");
  });
  it("limits history", () => {
    let state = createState();
    for (let i = 0; i < MAX_HISTORY + 5; i += 1)
      state = press(`1+${i}=C`, state);
    assert.equal(state.history.length, MAX_HISTORY);
  });
  it("keeps the expression editable after an error", () => {
    const failed = press("5/0=");
    assert.equal(failed.error, "Can't divide by zero");
    assert.equal(failed.expression, "5/0");
    const fixed = press(["<", "2", "="], failed);
    assert.equal(fixed.error, null);
    assert.equal(fixed.expression, "2.5");
  });
  it("uses the selected angle unit", () => {
    const radians = reduce(createState(), { type: "angle", value: "rad" });
    assert.equal(
      press([fn("sin"), "π", "/", "2", "="], radians).expression,
      "1",
    );
  });
});

describe("preview", () => {
  it("shows a live result for incomplete expressions", () => {
    assert.equal(preview(press("2+3*")), "5");
    assert.equal(preview(press([fn("sin"), "3", "0"])), "0.5");
  });
  it("shows nothing for a plain number, an invalid expression or after =", () => {
    assert.equal(preview(press("42")), null);
    assert.equal(preview(press("5/0")), null);
    assert.equal(preview(press("2+3=")), null);
  });
});

describe("delete and clear", () => {
  it("deletes one character, ans as a unit, and a whole result", () => {
    assert.equal(press("123<").expression, "12");
    assert.equal(press("2+3=CA<").expression, "");
    assert.equal(press("1+1=<").expression, "");
  });
  it("clears the expression but keeps memory, history and ans", () => {
    const state = press("2+3=C");
    assert.equal(state.expression, "");
    assert.equal(state.ans, 5);
    assert.equal(state.history.length, 1);
  });
});

describe("memory", () => {
  it("adds, subtracts, recalls and clears", () => {
    let state = press("5+5");
    state = reduce(state, { type: "memory", op: "add" });
    assert.equal(state.memory, 10);
    state = reduce(press("C3", state), { type: "memory", op: "subtract" });
    assert.equal(state.memory, 7);
    assert.equal(
      reduce(press("C", state), { type: "memory", op: "recall" }).expression,
      "7",
    );
    assert.equal(reduce(state, { type: "memory", op: "clear" }).memory, 0);
  });
  it("uses the result when memory is changed right after =", () => {
    const state = reduce(press("2+3="), { type: "memory", op: "add" });
    assert.equal(state.memory, 5);
  });
  it("recalls negative numbers as one operand", () => {
    const state = createState({ memory: -4 });
    assert.equal(
      press("2", reduce(press("3+", state), { type: "memory", op: "recall" }))
        .expression,
      "3+(-4)*2",
    );
  });
  it("ignores memory changes when nothing can be evaluated", () => {
    assert.equal(
      reduce(createState(), { type: "memory", op: "add" }).memory,
      0,
    );
  });
});

describe("recall", () => {
  it("inserts a history result as a new number", () => {
    assert.equal(
      reduce(press("2+3=C"), { type: "recall", text: "5" }).expression,
      "5",
    );
  });
  it("currentValue returns null for empty or erroneous input", () => {
    assert.equal(currentValue(createState()), null);
    assert.equal(currentValue(press("5/0=")), null);
  });
});
