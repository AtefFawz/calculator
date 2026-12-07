import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CalcError, ERRORS, evaluate, evaluateLenient, formatNumber, toDisplay, tokenize } from "../src/engine.js";

const calc = (source, options) => formatNumber(evaluate(source, options));
const fails = (source, message, options) =>
  assert.throws(
    () => evaluate(source, options),
    (error) => error instanceof CalcError && error.message === message,
    source,
  );

describe("arithmetic", () => {
  it("respects operator precedence", () => {
    assert.equal(calc("2+3*4"), "14");
    assert.equal(calc("10-6/2"), "7");
    assert.equal(calc("(2+3)*4"), "20");
  });
  it("handles unary signs and decimals", () => {
    assert.equal(calc("-2*-3"), "6");
    assert.equal(calc("1.5+.5"), "2");
    assert.equal(calc("-(3)"), "-3");
  });
  it("removes floating point noise", () => {
    assert.equal(calc("0.1+0.2"), "0.3");
    assert.equal(calc("0.1+0.2-0.3"), "0");
    assert.equal(calc("sqrt(2)^2"), "2");
  });
  it("supports implicit multiplication", () => {
    assert.equal(calc("2(3)(4)"), "24");
    assert.equal(calc("3sin(30)"), "1.5");
    assert.equal(calc("2π"), "6.28318530718");
  });
});

describe("powers, factorial and percent", () => {
  it("makes powers right-associative with lower precedence than unary minus", () => {
    assert.equal(calc("2^3^2"), "512");
    assert.equal(calc("-2^2"), "-4");
    assert.equal(calc("2^-2"), "0.25");
  });
  it("computes factorials", () => {
    assert.equal(calc("5!"), "120");
    assert.equal(calc("0!"), "1");
    fails("171!", ERRORS.overflow);
    fails("2.5!", ERRORS.domain);
  });
  it("treats % as divide by 100, and relative to the left operand after + or -", () => {
    assert.equal(calc("50%"), "0.5");
    assert.equal(calc("200*10%"), "20");
    assert.equal(calc("100+10%"), "110");
    assert.equal(calc("200-10%"), "180");
  });
});

describe("functions and constants", () => {
  it("computes trigonometry in degrees by default and snaps exact zeros", () => {
    assert.equal(calc("sin(30)"), "0.5");
    assert.equal(calc("sin(180)"), "0");
    assert.equal(calc("cos(90)"), "0");
    assert.equal(calc("asin(1)"), "90");
  });
  it("supports radians", () => {
    assert.equal(calc("sin(π/2)", { angle: "rad" }), "1");
    assert.equal(calc("cos(π)", { angle: "rad" }), "-1");
  });
  it("rejects tan at odd multiples of 90 degrees", () => {
    fails("tan(90)", ERRORS.domain);
    fails("tan(270)", ERRORS.domain);
    assert.equal(calc("tan(45)"), "1");
  });
  it("computes logarithms, roots and exponentials", () => {
    assert.equal(calc("log(1000)"), "3");
    assert.equal(calc("ln(e)"), "1");
    assert.equal(calc("sqrt(16)+cbrt(27)"), "7");
    assert.equal(calc("abs(-4)"), "4");
    assert.equal(calc("exp(1)"), "2.71828182846");
  });
  it("uses the ans constant", () => {
    assert.equal(calc("ans*2", { ans: 21 }), "42");
    fails("ans", ERRORS.syntax);
  });
});

describe("errors", () => {
  it("reports division by zero", () => {
    fails("1/0", ERRORS.divideByZero);
    fails("0^-1", ERRORS.divideByZero);
  });
  it("reports domain errors", () => {
    fails("sqrt(-1)", ERRORS.domain);
    fails("ln(0)", ERRORS.domain);
    fails("asin(2)", ERRORS.domain);
    fails("(-8)^0.5", ERRORS.domain);
  });
  it("reports overflow", () => {
    fails("10^400", ERRORS.overflow);
  });
  it("rejects malformed input and never executes code", () => {
    for (const bad of ["", "+", "1+", "1..2", "()", "1+*2", "alert(1)", "constructor", "ee", "sin", "2)", "(2"]) {
      assert.throws(() => evaluate(bad), CalcError, bad);
    }
  });
});

describe("evaluateLenient", () => {
  it("drops dangling operators and closes parentheses", () => {
    assert.equal(formatNumber(evaluateLenient("2+3*")), "5");
    assert.equal(formatNumber(evaluateLenient("sin(30")), "0.5");
    assert.equal(formatNumber(evaluateLenient("(2+(3")), "5");
  });
  it("still rejects what cannot be completed", () => {
    assert.throws(() => evaluateLenient("2+sin("), CalcError);
  });
});

describe("formatting", () => {
  it("normalizes results", () => {
    assert.equal(formatNumber(0.1 + 0.2), "0.3");
    assert.equal(formatNumber(-0), "0");
    assert.equal(formatNumber(1e21), "1e+21");
  });
  it("converts expressions for display", () => {
    assert.equal(toDisplay("2*3/4-1"), "2×3÷4−1");
    assert.equal(toDisplay("asin(sqrt(ans))"), "sin⁻¹(√(Ans))");
  });
  it("tokenizes constants and functions", () => {
    assert.deepEqual(
      tokenize("πe").map((t) => t.value),
      ["pi", "e"],
    );
  });
});
