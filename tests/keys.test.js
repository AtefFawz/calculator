import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createState, reduce } from "../src/calculator.js";
import { FUNCTION_NAMES } from "../src/engine.js";
import { MAIN_KEYS, MEMORY_KEYS, SCIENTIFIC_KEYS, actionForKey, actionsForText } from "../src/keys.js";

const run = (actions, state = createState()) => actions.reduce(reduce, state);

describe("key layout", () => {
  it("has the expected grid sizes", () => {
    assert.equal(MAIN_KEYS.length, 20);
    assert.equal(MEMORY_KEYS.length, 4);
    assert.equal(SCIENTIFIC_KEYS.length, 20);
  });
  it("labels every key for assistive technology", () => {
    for (const key of [...MAIN_KEYS, ...MEMORY_KEYS, ...SCIENTIFIC_KEYS]) assert.ok(key.aria.length > 0, key.label);
  });
  it("only uses functions the engine knows", () => {
    for (const key of [...SCIENTIFIC_KEYS, ...SCIENTIFIC_KEYS.map((k) => k.inverse).filter(Boolean)]) {
      const actions = [key.action].flat().filter(Boolean);
      for (const action of actions)
        if (action.type === "func") assert.ok(FUNCTION_NAMES.includes(action.name), action.name);
    }
  });
  it("produces valid expressions from composite keys", () => {
    const tenPower = SCIENTIFIC_KEYS.find((key) => key.label === "10ˣ")?.action;
    assert.equal(run([tenPower].flat()).expression, "10^(");
    const square = SCIENTIFIC_KEYS.find((key) => key.label === "x²")?.action;
    assert.equal(run([{ type: "digit", value: "7" }, square]).expression, "7^2");
  });
});

describe("keyboard", () => {
  it("maps digits, operators and editing keys", () => {
    assert.deepEqual(actionForKey("7"), { type: "digit", value: "7" });
    assert.deepEqual(actionForKey("*"), { type: "operator", value: "*" });
    assert.deepEqual(actionForKey("Enter"), { type: "equals" });
    assert.deepEqual(actionForKey("Backspace"), { type: "delete" });
    assert.deepEqual(actionForKey(","), { type: "dot" });
  });
  it("ignores other keys", () => {
    assert.equal(actionForKey("Shift"), null);
    assert.equal(actionForKey("z"), null);
  });
});

describe("paste", () => {
  it("accepts typographic operators and brackets", () => {
    assert.equal(run(actionsForText("2×(3+4)÷7")).expression, "2*(3+4)/7");
  });
  it("accepts functions without doubling their bracket", () => {
    assert.equal(run(actionsForText("sin(30)+SQRT(16)")).expression, "sin(30)+sqrt(16)");
  });
  it("skips unknown characters and thousands separators", () => {
    assert.equal(run(actionsForText("$1,000 abc")).expression, "1000");
  });
});
