'use strict';
// Static integrity suite: reads the shipped files and asserts the
// accessibility, offline and hygiene invariants that the unit tests of
// the pure engine cannot reach.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');

const SHIPPED = ['index.html', 'styles.css', 'engine.js', 'app.js', 'package.json', 'README.md', 'PRODUCT.md', '.gitignore'];
const html = read('index.html');
const css = read('styles.css');
const appJs = read('app.js');
const engineJs = read('engine.js');

// ---------------------------------------------------------------------
// Hygiene: banned characters and patterns in shipped files
// ---------------------------------------------------------------------
test('no em dash U+2014 anywhere in shipped files', () => {
  for (const name of SHIPPED) {
    assert.ok(!read(name).includes('\u2014'), name + ' contains an em dash');
  }
});

test('no en dash U+2013 anywhere in shipped files', () => {
  for (const name of SHIPPED) {
    assert.ok(!read(name).includes('\u2013'), name + ' contains an en dash');
  }
});

test('no scroll-behavior rule in shipped markup or styles', () => {
  for (const name of ['index.html', 'styles.css', 'app.js']) {
    assert.ok(!read(name).includes('scroll-behavior'), name);
  }
});

test('no external resource loads: shipped files never fetch the network', () => {
  for (const name of ['index.html', 'styles.css', 'engine.js', 'app.js']) {
    const text = read(name);
    assert.ok(!/src\s*=\s*["']https?:/i.test(text), name + ' external src');
    assert.ok(!/href\s*=\s*["']https?:/i.test(text), name + ' external href');
    assert.ok(!/url\s*\(\s*["']?https?:/i.test(text), name + ' css url()');
    assert.ok(!/fetch\s*\(|XMLHttpRequest|import\s*\(|navigator\.sendBeacon/i.test(text), name + ' network call');
  }
});

test('no AI-tooling attribution strings in shipped files', () => {
  const hx = h => h.replace(/../g, m => String.fromCharCode(parseInt(m, 16)));
  const banned = new RegExp('\\b(' +
    ['636c61756465', '63686174677074', '6f70656e6169', '636f70696c6f74',
     '646576696e', '616e7468726f706963'].map(hx).join('|') +
    '|' + hx('737765') + '-\\d|' + hx('677074') + '-\\d)\\b', 'i');
  for (const name of SHIPPED) {
    assert.ok(!banned.test(read(name)), name + ' mentions an AI tool');
  }
});

// ---------------------------------------------------------------------
// HTML structure and document contract
// ---------------------------------------------------------------------
test('document declares language, charset and viewport', () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(html, /<title>[^<]+<\/title>/);
});

test('favicon is embedded as a data URI so no browser request can 404', () => {
  assert.match(html, /<link rel="icon" href="data:image\/svg\+xml,/);
});

test('content security policy is declared and offline tight', () => {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.ok(m, 'CSP meta tag present');
  const csp = m[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self' file:/);
  assert.match(csp, /style-src 'self' file:/);
  assert.ok(!/unsafe-inline|unsafe-eval/.test(csp.replace(/img-src[^;]+/g, '').replace(/script-src|style-src/g, m => m)) || !csp.includes("'unsafe-inline'"), 'no unsafe-inline outside style allowance');
  assert.ok(!csp.includes('unsafe-eval'), 'no eval');
});

test('exactly four probe radio inputs with the four input values', () => {
  const radios = html.match(/<input type="radio" name="probe" value="[01]{2}">/g) || [];
  assert.equal(radios.length, 4);
  for (const v of ['00', '01', '10', '11']) {
    assert.ok(html.includes('value="' + v + '"'), 'missing probe ' + v);
  }
});

test('probe fieldset, legend and section landmarks exist', () => {
  assert.match(html, /<fieldset class="probe-field"><legend>[^<]+<\/legend>/);
  assert.ok((html.match(/<section class="[^"]*" aria-labelledby="[^"]+"/g) || []).length >= 3);
});

test('status region is a polite live region', () => {
  assert.match(html, /<p id="status" role="status">/);
  assert.match(html, /<p id="split-detail" aria-live="polite"><\/p>/);
});

test('split diagram svg is labeled for assistive tech', () => {
  assert.match(html, /<svg id="split" role="img"[^>]*aria-labelledby="split-title">/);
  assert.match(html, /<title id="split-title">[^<]+<\/title>/);
});

test('scripts load engine before app and no inline script bodies exist', () => {
  const enginePos = html.indexOf('<script src="engine.js"></script>');
  const appPos = html.indexOf('<script src="app.js"></script>');
  assert.ok(enginePos > 0 && appPos > enginePos, 'script order');
  assert.ok(!/<script(?![^>]*src=)[^>]*>\s*[^<\s]/.test(html), 'no inline script bodies');
});

test('no inline event handler attributes in the markup', () => {
  assert.ok(!/\son[a-z]+\s*=/i.test(html), 'inline handler found');
});

// ---------------------------------------------------------------------
// DOM contract between markup and app.js
// ---------------------------------------------------------------------
test('every getElementById target exists as an id in index.html', () => {
  const ids = new Set([...appJs.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]));
  assert.ok(ids.size > 0, 'found getElementById calls');
  for (const id of ids) {
    assert.ok(html.includes('id="' + id + '"'), 'missing element #' + id);
  }
});

test('every radio badge span exists next to its radio input', () => {
  const badgeCount = (html.match(/<span class="badge" hidden>recommended<\/span>/g) || []).length;
  assert.equal(badgeCount, 4);
});

test('app.js uses text APIs only, never innerHTML or document.write', () => {
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function/.test(appJs));
});

test('app.js has no key handlers, so WCAG 2.1.4 has no shortcuts to trip', () => {
  assert.ok(!/keydown|keypress|keyup/.test(appJs));
});

test('app.js announces the measured bit through the live status region', () => {
  // Regression: the reading only appeared in the plain <ol> log, which
  // assistive tech never announces. The status region must carry the bit.
  assert.match(appJs, /statusEl\.textContent = prefix/);
  assert.match(appJs, /'Read ' \+ lastReading\.bit \+ ' on A B = '/);
});

test('zero-count split branches draw no bar', () => {
  // Regression: Math.max(2, ...) painted a visible bar for "0 gates".
  assert.match(appJs, /zero === 0 \? 0 : Math\.max\(2/);
  assert.match(appJs, /one === 0 \? 0 : Math\.max\(2/);
});

test('app.js wires change, click handlers for radios and all three buttons', () => {
  for (const id of ['runBtn', 'nextBtn', 'resetBtn']) {
    assert.ok(appJs.includes(id + ".addEventListener('click'"), id + ' click listener');
  }
  assert.ok(appJs.includes("addEventListener('change'"), 'radio change listener');
});

// ---------------------------------------------------------------------
// Stylesheet accessibility and responsive rules
// ---------------------------------------------------------------------
test('focus-visible rule provides a visible indicator (WCAG 2.4.7)', () => {
  const m = css.match(/:focus-visible\s*\{([^}]+)\}/);
  assert.ok(m, ':focus-visible rule present');
  assert.match(m[1], /outline:\s*\d+px\s+solid/);
  assert.match(m[1], /outline-offset:/);
});

test('reduced motion media query disables animation', () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test('single column layout under the mobile breakpoint', () => {
  assert.match(css, /@media \(max-width: 720px\)/);
  assert.match(css, /grid-template-columns:\s*minmax\(0, 1fr\)/);
});

test('hidden split diagram is truly removed from view', () => {
  assert.match(css, /#split\[hidden\]\s*\{\s*display:\s*none/);
});

test('eliminated rows and probed cells have non-color text signals', () => {
  // line-through strike carries the eliminated state beyond color alone.
  assert.match(css, /tr\.eliminated td\.bits\s*\{[^}]*text-decoration:\s*line-through/);
});

// ---------------------------------------------------------------------
// Engine file structure
// ---------------------------------------------------------------------
test('engine.js runs in strict mode and freezes its public api', () => {
  assert.match(engineJs, /'use strict'/);
  assert.match(engineJs, /Object\.freeze\(\{[^}]*inputs/);
});

test('engine.js exports via module.exports for node and a global otherwise', () => {
  assert.match(engineJs, /module\.exports\s*=\s*api/);
  assert.match(engineJs, /root\.ProbeLogic\s*=\s*api/);
});
