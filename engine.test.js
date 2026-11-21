const {test} = require('node:test');
const assert = require('node:assert/strict');
const {inputs, output, analyze} = require('./engine.js');
const truth = {
  AND:(a,b)=>a&b, OR:(a,b)=>a|b, XOR:(a,b)=>a^b,
  NAND:(a,b)=>1-(a&b), NOR:(a,b)=>1-(a|b), XNOR:(a,b)=>1-(a^b), A:a=>a, B:(_a,b)=>b
};
const bit = (gate,input) => truth[gate](+input[0],+input[1]);
assert.deepEqual(inputs,['00','01','10','11']);
for (const gate of Object.keys(truth)) {
  for (let mask=0; mask<16; mask++) {
    test(`${gate} with observed input mask ${mask}`, () => {
      const seen = inputs.filter((_,index)=>mask & (1<<index));
      const unused = inputs.filter(input=>!seen.includes(input));
      for (const input of inputs) assert.equal(output(gate,input),bit(gate,input));
      const observations = Object.fromEntries(seen.map(input=>[input,bit(gate,input)]));
      const expected = Object.keys(truth).filter(other=>seen.every(input=>bit(gate,input)===bit(other,input)));
      const actual = analyze(observations);
      assert.deepEqual(actual.candidates,expected);
      assert.deepEqual(actual.choices.map(x=>x.input),unused);
      let best=null;
      let balance=Infinity;
      for (const row of actual.choices) {
        const one=expected.filter(other=>bit(other,row.input)===1).length;
        assert.equal(row.one,one);
        assert.equal(row.zero,expected.length-one);
        assert.ok(row.gain>=0 && row.gain<=1);
        const delta=Math.abs(row.zero-row.one);
        if (row.zero && row.one && delta<balance) { best=row.input; balance=delta; }
      }
      assert.equal(actual.recommended,best);
    });
  }
}
test('inconsistent input has no candidate and no recommendation', () => {
  const impossible=analyze({'00':0,'01':0,'10':0,'11':0});
  assert.deepEqual(impossible,{candidates:[],choices:[],recommended:null});
});
test('invalid bit, input and unknown gate are rejected', () => {
  assert.throws(()=>analyze({'00':'0'}),RangeError);
  assert.throws(()=>analyze({'bad':0}),RangeError);
  assert.throws(()=>output('UNKNOWN','00'),RangeError);
});
test('the opening recommendation splits all eight candidates into equal groups', () => {
  assert.equal(analyze({}).recommended,'01');
  assert.deepEqual(analyze({}).choices.find(x=>x.input==='01'),{input:'01',one:4,zero:4,gain:1});
});
