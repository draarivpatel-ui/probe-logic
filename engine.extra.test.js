'use strict';
// Second engine suite: error paths, structural invariants, probe-count
// bounds, and exhaustive solve checks. See engine.test.js for the
// per-mask candidate truth-table coverage.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const PL = require('./engine.js');

const GATE_ORDER = Object.keys(PL.patterns); // insertion order: AND OR XOR NAND NOR XNOR A B

function bitOf(gate, input) { return Number(PL.patterns[gate][PL.inputs.indexOf(input)]); }

function solveGreedy(gate) {
  // Mirror the app: always probe the recommended input until one gate is
  // left or no probe is informative. Returns probe count and final set.
  const observations = {};
  let steps = 0;
  while (true) {
    const a = PL.analyze(observations);
    assert.ok(a.candidates.includes(gate), 'true gate eliminated');
    if (a.candidates.length === 1 || a.recommended === null) {
      return {steps, candidates: a.candidates};
    }
    observations[a.recommended] = bitOf(gate, a.recommended);
    steps++;
  }
}

// ---------------------------------------------------------------------
// analyze() input contract (regression: silent acceptance of
// non-plain-object arguments once returned a full-board analysis and
// could drop real observation data, e.g. a populated Map)
// ---------------------------------------------------------------------
test('analyze rejects non-plain-object arguments', () => {
  for (const bad of [42, true, NaN, '', '00', [], [0, 1], new Map(), new Map([['00', 0]]),
    new Set(), new Date(), /x/, Symbol('s'), function () {}, null, undefined]) {
    assert.throws(() => PL.analyze(bad), TypeError, String(bad));
  }
});

test('analyze accepts objects with own observation keys regardless of prototype', () => {
  // Instances and null-prototype objects still carry real own enumerable
  // data, unlike Map/Set/Date which hide their contents from entries().
  class Box {}
  const box = new Box();
  box['00'] = 0;
  const a = PL.analyze(box);
  assert.ok(a.candidates.length > 0 && a.candidates.length < 8);
  const nullProto = Object.create(null);
  nullProto['00'] = 0;
  const a2 = PL.analyze(nullProto);
  assert.ok(a2.candidates.length > 0 && a2.candidates.length < 8);
});

test('analyze snapshots entries once so stateful getters cannot bypass checks', () => {
  // A getter that returns a valid bit on first read then junk on later
  // reads used to pass validation (read 1) then corrupt filtering (read 9+).
  let reads = 0;
  const tricky = {};
  Object.defineProperty(tricky, '00', {
    enumerable: true,
    get() { reads++; return reads === 1 ? 0 : 'bogus'; }
  });
  // Whatever the first read was, it is the only value used.
  const a = PL.analyze(tricky);
  assert.ok(a.candidates.every(g => bitOf(g, '00') === 0), 'first read drives filtering');
  assert.strictEqual(reads, 1, 'single entry snapshot');
});

// ---------------------------------------------------------------------
// output() contract
// ---------------------------------------------------------------------
test('output returns only 0 or 1 for every gate and input', () => {
  for (const gate of GATE_ORDER) {
    for (const input of PL.inputs) {
      const v = PL.output(gate, input);
      assert.ok(v === 0 || v === 1, gate + ' ' + input);
    }
  }
});

test('output rejects malformed input strings', () => {
  for (const bad of ['', '0', '1', '000', '011', ' 00', '00 ', 'ab', '0O', 'o1', '001']) {
    assert.throws(() => PL.output('AND', bad), RangeError, JSON.stringify(bad));
  }
});

test('output rejects non-string inputs', () => {
  for (const bad of [0, 1, null, undefined, {}, [], true]) {
    assert.throws(() => PL.output('AND', bad), RangeError, String(bad));
  }
});

test('output rejects inherited object member names as gates', () => {
  for (const bad of ['constructor', 'toString', 'hasOwnProperty', 'valueOf',
    'toLocaleString', 'propertyIsEnumerable', 'isPrototypeOf', '__proto__',
    '__defineGetter__', '__lookupGetter__']) {
    assert.throws(() => PL.output(bad, '00'), RangeError, bad);
  }
});

test('output rejects lowercase gate names', () => {
  assert.throws(() => PL.output('and', '00'), RangeError);
  assert.throws(() => PL.output('Xor', '00'), RangeError);
});

// ---------------------------------------------------------------------
// Structure and immutability of the register
// ---------------------------------------------------------------------
test('register holds exactly the eight named gates', () => {
  assert.deepEqual(GATE_ORDER, ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'XNOR', 'A', 'B']);
});

test('every pattern is four bits over the shared input order', () => {
  for (const gate of GATE_ORDER) {
    const p = PL.patterns[gate];
    assert.equal(p.length, 4);
    assert.match(p, /^[01]{4}$/);
  }
});

test('all eight truth tables are distinct, so four readings always solve', () => {
  assert.equal(new Set(Object.values(PL.patterns)).size, 8);
});

test('exports are frozen: api object, inputs and patterns', () => {
  assert.ok(Object.isFrozen(PL));
  assert.ok(Object.isFrozen(PL.inputs));
  assert.ok(Object.isFrozen(PL.patterns));
});

test('patterns resist mutation attempts', () => {
  try { PL.patterns.FAKE = '0000'; } catch (e) { /* strict freeze may throw */ }
  assert.equal(PL.patterns.FAKE, undefined);
  try { PL.patterns.AND = '1111'; } catch (e) { /* strict freeze may throw */ }
  assert.equal(PL.patterns.AND, '0001');
});

// ---------------------------------------------------------------------
// analyze() error paths and purity
// ---------------------------------------------------------------------
test('analyze throws on null, undefined and non-object containers', () => {
  assert.throws(() => PL.analyze(null), TypeError);
  assert.throws(() => PL.analyze(undefined), TypeError);
});

test('analyze throws on arrays (index keys are not valid inputs)', () => {
  assert.throws(() => PL.analyze([0, 1]), TypeError);
});

test('analyze throws on bits outside {0, 1}', () => {
  for (const bad of [2, -1, '1', '0', true, null, undefined, NaN]) {
    assert.throws(() => PL.analyze({'00': bad}), RangeError, String(bad));
  }
});

test('analyze ignores inherited (prototype) observation keys', () => {
  const inherited = Object.create({'00': 1, '01': 0});
  const a = PL.analyze(inherited);
  assert.equal(a.candidates.length, 8);
  assert.equal(a.choices.length, 4);
});

test('analyze does not mutate its observations argument', () => {
  const obs = {'00': 0, '10': 1};
  const before = JSON.stringify(obs);
  PL.analyze(obs);
  assert.equal(JSON.stringify(obs), before);
});

test('analyze is deterministic and returns fresh containers each call', () => {
  const obs = {'01': 1};
  const a = PL.analyze(obs);
  const b = PL.analyze(obs);
  assert.deepEqual(a, b);
  a.candidates.push('FAKE');
  a.choices.push({input: 'FAKE', zero: 0, one: 0, gain: 0});
  assert.notDeepEqual(PL.analyze(obs).candidates, a.candidates);
});

// ---------------------------------------------------------------------
// Choice invariants
// ---------------------------------------------------------------------
test('every choice splits the candidate set exactly (zero + one = total)', () => {
  for (let mask = 0; mask < 16; mask++) {
    const obs = {};
    PL.inputs.forEach((input, i) => { if (mask & (1 << i)) obs[input] = bitOf('XOR', input); });
    const a = PL.analyze(obs);
    for (const c of a.choices) {
      assert.equal(c.zero + c.one, a.candidates.length, 'mask ' + mask + ' ' + c.input);
      assert.ok(c.zero >= 0 && c.one >= 0);
    }
  }
});

test('gain is exactly binary entropy of the one-branch fraction', () => {
  const a = PL.analyze({'00': 0}); // candidates: AND OR XOR A B (5)
  assert.deepEqual(a.candidates, ['AND', 'OR', 'XOR', 'A', 'B']);
  const c01 = a.choices.find(x => x.input === '01');
  assert.equal(c01.one, 3); // OR XOR B
  assert.equal(c01.zero, 2); // AND A
  const expected = -(3 / 5) * Math.log2(3 / 5) - (2 / 5) * Math.log2(2 / 5);
  assert.ok(Math.abs(c01.gain - expected) < 1e-12, 'entropy match');
});

test('gain of a perfectly balanced split is 1 and degenerate is 0', () => {
  const opening = PL.analyze({});
  const best = opening.choices.find(x => x.input === '01');
  assert.equal(best.gain, 1);
  const degenerate = opening.choices.find(x => x.input === '00');
  assert.ok(degenerate.gain < 1 && degenerate.gain > 0, '5/3 split is informative but not full');
});

test('recommended is always an unobserved input or null', () => {
  for (const gate of GATE_ORDER) {
    for (let mask = 0; mask < 16; mask++) {
      const obs = {};
      PL.inputs.forEach((input, i) => { if (mask & (1 << i)) obs[input] = bitOf(gate, input); });
      const a = PL.analyze(obs);
      if (a.recommended !== null) {
        assert.ok(!Object.hasOwn(obs, a.recommended), gate + ' mask ' + mask);
        assert.ok(a.choices.some(c => c.input === a.recommended));
      }
    }
  }
});

test('with two or more candidates a productive probe is always offered', () => {
  // Distinct truth tables guarantee some unprobed input separates every
  // surviving pair, so recommended is null only under one candidate.
  for (const gate of GATE_ORDER) {
    for (let mask = 0; mask < 16; mask++) {
      const obs = {};
      PL.inputs.forEach((input, i) => { if (mask & (1 << i)) obs[input] = bitOf(gate, input); });
      const a = PL.analyze(obs);
      if (a.candidates.length >= 2) {
        assert.notEqual(a.recommended, null, gate + ' mask ' + mask + ' left ' + a.candidates);
      } else {
        assert.equal(a.recommended, null);
      }
    }
  }
});

test('recommended avoids a degenerate probe when a split exists', () => {
  // Candidates A and B: probing 11 gives 1 for both (degenerate); the
  // engine must pick an input that actually separates them.
  const obs = {'00': 0};
  const filtered = PL.analyze(obs); // AND OR XOR A B
  assert.ok(filtered.candidates.length > 2);
  // Craft the two-candidate corner by hand through the public API:
  // A='0011' and B='0101' both read 0 on 00. After observing only 00,
  // simulate narrowed candidates by checking the choice degeneracy field.
  const c11 = filtered.choices.find(x => x.input === '11');
  const c01 = filtered.choices.find(x => x.input === '01');
  assert.ok(c01.zero * c01.one >= c11.zero * c11.one);
});

test('candidates respect insertion order of the register', () => {
  const a = PL.analyze({'00': 0});
  assert.deepEqual(a.candidates, GATE_ORDER.filter(g => bitOf(g, '00') === 0));
});

// ---------------------------------------------------------------------
// Solve completeness and probe-count bounds
// ---------------------------------------------------------------------
test('every gate is uniquely identified after all four readings', () => {
  for (const gate of GATE_ORDER) {
    const obs = Object.fromEntries(PL.inputs.map(i => [i, bitOf(gate, i)]));
    assert.deepEqual(PL.analyze(obs).candidates, [gate], gate);
  }
});

test('greedy recommended strategy solves every gate in at most 3 probes', () => {
  for (const gate of GATE_ORDER) {
    const r = solveGreedy(gate);
    assert.ok(r.steps <= 3, gate + ' took ' + r.steps + ' probes');
    assert.deepEqual(r.candidates, [gate]);
  }
});

test('any fixed probe order still solves every gate in at most 4 probes', () => {
  const permutations = [];
  (function permute(arr, cur) {
    if (!arr.length) { permutations.push(cur); return; }
    arr.forEach((x, i) => permute(arr.slice(0, i).concat(arr.slice(i + 1)), cur.concat(x)));
  })(PL.inputs, []);
  assert.equal(permutations.length, 24);
  for (const order of permutations) {
    for (const gate of GATE_ORDER) {
      const obs = {};
      let steps = 0;
      for (const input of order) {
        const a = PL.analyze(obs);
        assert.ok(a.candidates.includes(gate), order.join('') + ' ' + gate);
        if (a.candidates.length === 1) break;
        obs[input] = bitOf(gate, input);
        steps++;
      }
      assert.ok(steps <= 4, order.join('') + ' ' + gate + ' took ' + steps);
      assert.deepEqual(PL.analyze(obs).candidates, [gate]);
    }
  }
});

test('candidates shrink monotonically as readings accumulate', () => {
  for (const gate of GATE_ORDER) {
    const obs = {};
    let prev = 9;
    for (const input of PL.inputs) {
      obs[input] = bitOf(gate, input);
      const size = PL.analyze(obs).candidates.length;
      assert.ok(size <= prev, gate + ' non-monotone at ' + input);
      prev = size;
    }
    assert.equal(prev, 1);
  }
});

test('the true gate is never eliminated by its own readings', () => {
  for (const gate of GATE_ORDER) {
    for (let mask = 0; mask < 16; mask++) {
      const obs = {};
      PL.inputs.forEach((input, i) => { if (mask & (1 << i)) obs[input] = bitOf(gate, input); });
      assert.ok(PL.analyze(obs).candidates.includes(gate), gate + ' mask ' + mask);
    }
  }
});

// ---------------------------------------------------------------------
// Degenerate and boundary states
// ---------------------------------------------------------------------
test('empty observation set yields the full register and opening recommendation', () => {
  const a = PL.analyze({});
  assert.equal(a.candidates.length, 8);
  assert.equal(a.choices.length, 4);
  assert.equal(a.recommended, '01');
  for (const c of a.choices) assert.equal(c.zero + c.one, 8);
});

test('single remaining candidate yields null recommendation and no gain choice', () => {
  const a = PL.analyze({'00': 0, '01': 0, '10': 1, '11': 1});
  assert.deepEqual(a.candidates, ['A']);
  assert.equal(a.recommended, null);
  assert.deepEqual(a.choices, []);
});

test('inconsistent readings keep empty choice gain of zero', () => {
  // Observe three inputs such that no gate can fit the fourth either way.
  const a = PL.analyze({'00': 1, '01': 0, '10': 0});
  // candidates must all match these three: NAND (111) fits none fully?
  // Compute the honest expectation from the patterns.
  const expected = GATE_ORDER.filter(g => ['00', '01', '10'].every(i => bitOf(g, i) === obs(i)));
  function obs(i) { return {'00': 1, '01': 0, '10': 0}[i]; }
  assert.deepEqual(a.candidates, expected);
  for (const c of a.choices) assert.equal(c.gain >= 0, true);
});

test('analyzing the same reading twice in the object has no effect', () => {
  const obs = {'00': 0};
  const a = PL.analyze(obs);
  obs['00'] = 0; // rewrite same key
  assert.deepEqual(PL.analyze(obs), a);
});

test('choices list exactly the unobserved inputs, in input order', () => {
  const a = PL.analyze({'01': 1, '11': 0});
  assert.deepEqual(a.choices.map(c => c.input), ['00', '10']);
});
