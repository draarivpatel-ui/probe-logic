(function(root) {
  'use strict';
  const inputs = Object.freeze(['00', '01', '10', '11']);
  const patterns = Object.freeze({ AND:'0001', OR:'0111', XOR:'0110', NAND:'1110', NOR:'1000', XNOR:'1001', A:'0011', B:'0101' });
  function output(gate, input) {
    if (!Object.hasOwn(patterns, gate) || !inputs.includes(input)) throw new RangeError('Unknown gate or input');
    return Number(patterns[gate][inputs.indexOf(input)]);
  }
  function entropy(p) {
    return p === 0 || p === 1 ? 0 : -p*Math.log2(p) - (1-p)*Math.log2(1-p);
  }
  const blockedPrototypes = [
    Array.prototype, Map.prototype, Set.prototype, WeakMap.prototype, WeakSet.prototype,
    Date.prototype, RegExp.prototype, Promise.prototype, Error.prototype,
    Boolean.prototype, Number.prototype, String.prototype, ArrayBuffer.prototype,
    DataView.prototype, Object.getPrototypeOf(Uint8Array.prototype)
  ];
  if (typeof SharedArrayBuffer === 'function') blockedPrototypes.push(SharedArrayBuffer.prototype);
  if (typeof WeakRef === 'function') blockedPrototypes.push(WeakRef.prototype);
  if (typeof FinalizationRegistry === 'function') blockedPrototypes.push(FinalizationRegistry.prototype);

  function isObservationContainer(value) {
    if (typeof value !== 'object' || value === null) return false;
    let proto = Object.getPrototypeOf(value);
    while (proto !== null) {
      if (blockedPrototypes.includes(proto)) return false;
      if (proto === Object.prototype) return true;
      proto = Object.getPrototypeOf(proto);
    }
    return true;
  }

  function analyze(observations) {
    if (!isObservationContainer(observations)) {
      throw new TypeError('observations must be a plain object');
    }
    // Snapshot the own enumerable pairs once: the same list drives validation,
    // candidate filtering and the unprobed-input set, so getters cannot show
    // different data to different reads.
    const entries = Object.entries(observations);
    for (const [input, bit] of entries) {
      if (!inputs.includes(input) || (bit !== 0 && bit !== 1)) throw new RangeError('Invalid observation');
    }
    const seen = new Set(entries.map(([input]) => input));
    const candidates = Object.keys(patterns).filter(gate => entries.every(([input, bit]) => output(gate, input) === bit));
    const choices = inputs.filter(input => !seen.has(input)).map(input => {
      const one = candidates.filter(gate => output(gate, input) === 1).length;
      const zero = candidates.length - one;
      return { input, zero, one, gain: candidates.length ? entropy(one / candidates.length) : 0 };
    });
    // For binary outputs, maximizing the branch product maximizes information gain.
    const best = choices.reduce((prev, next) => !prev || next.zero*next.one > prev.zero*prev.one ? next : prev, null);
    return { candidates, choices, recommended: candidates.length > 1 && best && best.zero && best.one ? best.input : null };
  }
  const api = Object.freeze({ inputs, patterns, output, analyze });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ProbeLogic = api;
})(globalThis);
