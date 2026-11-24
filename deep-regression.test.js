'use strict';
// Boundary regressions for observation-container validation and keyboard
// navigation in the static shell.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PL = require('./engine.js');

test('a Map cannot spoof the plain-object tag and silently drop readings', () => {
  const spoofed = new Map([['00', 0]]);
  Object.defineProperty(spoofed, Symbol.toStringTag, { value: 'Object' });
  assert.throws(() => PL.analyze(spoofed), TypeError);
});

test('a valid observation object keeps working when it carries a custom string tag', () => {
  const observations = { '00': 0 };
  Object.defineProperty(observations, Symbol.toStringTag, { value: 'ObservationBox' });
  const result = PL.analyze(observations);
  assert.ok(result.candidates.length > 0);
  assert.ok(result.candidates.length < 8);
  assert.ok(result.candidates.every((gate) => PL.output(gate, '00') === 0));
});

test('user class instances with custom tags remain valid observation containers', () => {
  class ObservationBox {}
  const observations = new ObservationBox();
  observations['01'] = 1;
  Object.defineProperty(observations, Symbol.toStringTag, { value: 'ObservationBox' });
  const result = PL.analyze(observations);
  assert.ok(result.candidates.length > 0);
  assert.ok(result.candidates.every((gate) => PL.output(gate, '01') === 1));
});

test('the keyboard skip link targets the main landmark', () => {
  const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
  assert.match(html, /<a[^>]*class="skip-link"[^>]*href="#main"/);
  assert.match(html, /<main[^>]*id="main"/);
  const css = fs.readFileSync(__dirname + '/styles.css', 'utf8');
  assert.match(css, /\.skip-link/);
  assert.match(css, /\.skip-link:focus/);
});
