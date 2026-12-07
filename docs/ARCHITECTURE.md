# Architecture

The app is a static site with no build step. State flows in one direction:

```text
key press / keyboard / paste ──▶ action ──▶ reduce(state, action) ──▶ new state ──▶ render()
                                               │
                                               └── engine.evaluate(...) for results and preview
```

## Modules

| Module              | Responsibility                                                  | Touches DOM |
| ------------------- | --------------------------------------------------------------- | ----------- |
| `src/engine.js`     | Tokenize, parse and evaluate expressions; format numbers        | no          |
| `src/calculator.js` | Decide what each key does to the expression; history and memory | no          |
| `src/keys.js`       | Key layout, keyboard and paste → actions                        | no          |
| `src/storage.js`    | Validated persistence; never throws                             | storage     |
| `src/pwa.js`        | Service worker, install prompt, iOS hint, update banner         | yes         |
| `src/main.js`       | Builds keys, renders state, wires events                        | yes         |

Because the first three modules are pure, the whole calculator is unit-tested without a browser.

## Expression engine

Expressions are strings in a canonical ASCII form (`*`, `/`, `-`, `sqrt(`, `π`). The UI converts them to typographic form (`×`, `÷`, `−`, `√(`) only for display (`toDisplay`).

Evaluation is a recursive-descent parser; there is no `eval` and no `Function`:

```text
expression := term (("+" | "-") term)*
term       := unary (("*" | "/") unary | implicit power)*
unary      := ("-" | "+") unary | power
power      := postfix ("^" unary)?                  right-associative
postfix    := primary ("!" | "%")*
primary    := number | constant | function "(" expression ")" | "(" expression ")"
```

- **Implicit multiplication** is accepted wherever an operand follows an operand (`2π`, `3(4)`, `2sin(30)`).
- **Percent** divides by 100. As the right operand of `+` or `-` it is taken relative to the left operand (`100 + 10%` = `110`).
- **Floating-point noise** is removed after every operation with `toPrecision(15)`; the final result is rounded to 12 significant digits. Trigonometric results below 1e-12 are snapped to zero.
- **Errors** are `CalcError` instances with user-facing messages (invalid expression, divide by zero, undefined, too large). Anything else is a bug.
- `evaluateLenient` powers the live preview: it drops dangling operators and closes open brackets.

## State machine

`reduce(state, action)` in `src/calculator.js` is a pure function. The state holds the expression being typed, the previous expression (shown after `=`), an error message, `ans`, the angle unit, memory and history.

Input rules live here rather than in the engine, so typing can never produce most invalid expressions: one dot per number, no leading zeros, a trailing operator is replaced, a leading `-` is allowed only as a sign, `)` only closes an open bracket, and postfix signs need an operand. Actions are plain objects (`{ type: "digit", value: "7" }`), which makes keyboard, paste, buttons and the 10ˣ key (a sequence of actions) share one path.

## Interface

- Keys are described declaratively in `src/keys.js` and built by `main.js`. Adding a key is one entry.
- The layout is mobile-first. The scientific pad is hidden on narrow screens behind the **fx** button and shown beside the keypad from 640 px wide (this includes phones in landscape, with tighter key heights below 520 px of height).
- Colours are CSS custom properties on `:root`, overridden for `[data-theme="dark"]`. An inline script in `index.html` sets the theme before first paint; without JavaScript the stylesheet follows `prefers-color-scheme`.
- Layout uses logical properties (`inset-inline-start`, `text-align: end`), while the display itself is forced to `dir="ltr"` because numbers and operators always read left to right.

## PWA

- `manifest.webmanifest` declares a standalone app with 192, 512 and maskable icons. iOS uses `apple-touch-icon.png` and the `apple-mobile-web-app-*` meta tags.
- `sw.js` precaches the app shell and serves it cache-first, so the app opens offline. Navigations fall back to `index.html`.
- Updates: a new `sw.js` (the cache name includes `VERSION`) installs in the background and waits. `pwa.js` shows "A new version is available", and the Reload button messages the worker to `skipWaiting`; the page reloads on `controllerchange`.
- Install: Chromium browsers fire `beforeinstallprompt`, which `pwa.js` keeps to power the Install button. iOS has no such event, so the app shows instructions once and from the same button.
- Tests check that the manifest icons exist with the declared sizes, that every module is precached, and that `VERSION` matches `package.json`.

## Persistence

`localStorage` holds `calculator:v2` (angle, memory, `ans`, history, scientific-pad state) and `calculator:theme`. Loading validates every field and falls back to defaults, and writes swallow quota or privacy-mode errors.
