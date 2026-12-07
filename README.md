# Calculator

A scientific calculator that installs on your phone like a native app and works fully offline. Built with plain HTML, CSS and ES modules: no framework, no build step, and no `eval`.

<p>
  <img src="docs/screenshots/basic-light.png" alt="Basic keypad, light theme" width="240" />
  <img src="docs/screenshots/scientific-dark.png" alt="Scientific keys, dark theme" width="240" />
  <img src="docs/screenshots/landscape-dark.png" alt="Landscape layout" width="360" />
</p>

## Features

- **Scientific functions:** brackets, `^`, `√`, `∛`, `x²`, `x³`, `x⁻¹`, `|x|`, `x!`, `%`, `π`, `e`, `eˣ`, `10ˣ`, `ln`, `log`, `sin`, `cos`, `tan` and their inverses, `Ans`
- **Degrees and radians** with exact results where they should be (`sin 180° = 0`, `tan 90°` is reported as undefined)
- **Live preview:** the result updates while you type, and open brackets are closed automatically
- **Memory** (MC, MR, M+, M−) and a **history** of the last 50 calculations; both survive reloads
- **Handheld-style percent:** `100 + 10%` is `110`, `200 × 10%` is `20`
- **Clean numbers:** `0.1 + 0.2` is `0.3`; division by zero and other invalid input show a clear message and stay editable
- **Copy and paste:** tap the result to copy it; paste text such as `2×(3+4)` or `sin(30)+5`
- **Installable PWA:** home-screen icon, full-screen window, offline use, update prompt
- **Light and dark theme** that follows the system and remembers your choice
- **Responsive:** phone portrait, phone landscape (scientific keys beside the keypad), tablet and desktop, including notched screens
- **Accessible:** labelled keys, live-region result, visible focus, full keyboard use, reduced-motion support

## Install on your phone

Open the deployed site in the phone's browser (HTTPS is required for installation).

| Device                     | Steps                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------- |
| **Android (Chrome)**       | Tap **Install** in the app's header, or the browser menu → **Install app**.            |
| **iPhone / iPad**          | In Safari tap **Share** → **Add to Home Screen** → **Add**. The app shows these steps. |
| **Desktop (Chrome, Edge)** | Click the install icon in the address bar, or **Install** in the app's header.         |

After the first visit the app works without a connection. When a new version is published, a banner offers a one-tap reload.

## Using it

| Key                 | Action                                                       |
| ------------------- | ------------------------------------------------------------ |
| `0`–`9`, `.` or `,` | Digits and decimal point                                     |
| `+` `-` `*` `/` `^` | Operators                                                    |
| `(` `)` `!` `%`     | Brackets, factorial, percent                                 |
| `p`, `e`            | π and e                                                      |
| `Enter` or `=`      | Calculate                                                    |
| `Backspace`         | Delete the last character (a function name goes as one unit) |
| `Esc` or `Delete`   | Clear                                                        |
| `Ctrl/Cmd + C`      | Copy the result (when no text is selected)                   |

On narrow screens the **fx** button reveals the scientific keys. **INV** switches `sin` `cos` `tan` to their inverses and **DEG/RAD** switches the angle unit.

Behaviours worth knowing:

- After `=`, an operator continues from the result, a digit starts a new calculation, and a function wraps the result (`9 = √` gives `√(9)`).
- `2π`, `3(4)` and `2sin(30)` multiply implicitly.
- `-2^2` is `-4` and `2^3^2` is `512` (powers are right-associative).
- Results are rounded to 12 significant digits.

## Development

Requires Node 20 or newer (`.nvmrc` pins 22).

```bash
npm install
npm start          # http://localhost:3000 (ES modules and the service worker need a server)
npm test           # unit tests with node:test
npm run lint       # ESLint
npm run check      # lint + format check + tests (what CI runs)
npm run format     # Prettier
npm run icons      # re-render PNG icons from icons/icon.svg
```

There is no build step: the repository root is the site.

### Project structure

```text
index.html               page markup and early theme script
manifest.webmanifest     PWA manifest
sw.js                    offline service worker
icons/                   icon.svg (source) and generated PNGs
styles/main.css          design tokens (light/dark) and components
src/engine.js            tokenizer, parser, evaluation and number formatting
src/calculator.js        input rules and state machine: reduce(state, action)
src/keys.js              key layout, keyboard and paste mapping
src/storage.js           validated localStorage persistence
src/pwa.js               service worker registration, install prompt, update banner
src/main.js              DOM wiring and rendering
tests/                   unit tests (engine, input rules, keys, PWA files)
docs/ARCHITECTURE.md     how the pieces fit together
```

The maths and the input rules are pure functions with no DOM access, so every behaviour above is covered by tests. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains the design.

## Deploying to GitHub Pages

1. Push the repository to GitHub.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main` (or `master`). `.github/workflows/pages.yml` runs the checks and publishes the site.

All asset paths are relative, so it works from `https://<user>.github.io/<repo>/`. Any other static host (Netlify, Vercel, Cloudflare Pages) also works: publish `index.html`, `manifest.webmanifest`, `sw.js`, `src/`, `styles/` and `icons/`.

### Releasing

Bump `version` in `package.json` **and** `VERSION` in `sw.js`, add a [`CHANGELOG.md`](CHANGELOG.md) entry and push. The service worker's cache name comes from `VERSION`, which is how installed apps find out there is an update; a test fails if the two versions differ.

## Browser support

Current Chrome, Edge, Firefox and Safari (iOS 16.4+ recommended). The app needs `<dialog>`, ES modules and CSS logical properties. Installation needs a browser with PWA support; everything else works in any browser.

## Limitations

- Reloading the page starts a fresh expression; only memory, history, angle unit and theme are stored.
- There is no unit conversion, graphing, complex-number or base-N mode.
- Results are IEEE-754 doubles rounded to 12 digits, so extremely large or precise results are approximate.

## License

No license has been chosen yet. Add a `LICENSE` file before accepting contributions.
