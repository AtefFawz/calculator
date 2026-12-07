# Changelog

All notable changes are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.1.0]

### Added

- **Installable app (PWA).** Web app manifest, offline service worker, 192/512/maskable/Apple icons, an Install button for Android and desktop, step-by-step install instructions for iPhone, and an "update available" banner.
- **Scientific calculator.** Brackets, powers, square and cube roots, `x²` `x³` `x⁻¹`, `|x|`, factorial, percent, `π`, `e`, `eˣ`, `10ˣ`, `ln`, `log`, `sin` `cos` `tan` with inverse functions, degrees/radians, and `Ans`.
- Live result preview while typing, with automatic closing of open brackets.
- Memory keys (MC, MR, M+, M−) and a calculation history that survive reloads.
- Tap the result (or press `Ctrl/Cmd+C`) to copy it; pasted text such as `2×(3+4)` or `sin(30)` is understood.
- Layout for phones in portrait, landscape and desktop, with safe-area support for notched devices.
- Clear messages for errors (division by zero, undefined results, overflow) and a keyboard-editable expression after an error.
- ESLint, 68 unit tests (engine, input rules, key layout, PWA files) and a GitHub Pages deployment workflow.

### Changed

- Percent works like a handheld calculator: `100 + 10%` is `110`.
- Trigonometric results that are really zero are shown as `0` (`sin 180° = 0`).

## [2.0.0]

### Changed

- Replaced `eval` with a safe recursive-descent expression engine.
- Merged the duplicate stylesheets into one tokenised stylesheet with light/dark themes (system default, remembered choice, no flash on load).
- Split the code into ES modules and added unit tests, Prettier and CI.
- Keyboard support, accessible markup (`aria-live` display, labelled keys, switch role for the theme toggle, visible focus, reduced motion).

## [1.0.0]

- Initial four-function calculator.
