# Probe Logic - product notes

## What it is

A single-page local lab for practicing deductive reasoning on two-input logic
gates. The app picks a hidden gate, and the student chooses which input pair
(A B = 00, 01, 10, or 11) to measure next. An analysis engine shows how each
candidate probe would split the remaining candidate gates and recommends the
most even split; the student may follow or override it. Each run records a
simulated, perfect reading until exactly one gate survives.

## Audience (assumption)

Students learning introductory digital logic - truth tables, the eight
two-input gates (AND, OR, XOR, NAND, NOR, XNOR, A, B), and information-style
reasoning about which measurement is most informative. This audience is an
assumption made for this prototype, not a confirmed requirement.

## Stack (assumption)

Static, dependency-free files: HTML, CSS, and two plain JavaScript files
(`engine.js`, `app.js`). No build step, no packages, no network calls; the
page opens directly from disk as `index.html`. This stack is an assumption
made for this prototype, not a confirmed requirement.

## Boundaries

- All readings are simulated and always correct. Real probe noise, flaky
  contacts, and measurement error are out of scope.
- The hidden gate is always one of the eight listed gates; missing or
  unexpected gates are out of scope.
- The app runs entirely locally; there is no persistence, sharing, or
  account layer.
