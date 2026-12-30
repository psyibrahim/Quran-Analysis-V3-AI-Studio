import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bloodCounter } from '../src/labs/relations/bloodSurvey';
import { hypotheses, survey } from '../src/labs/relations/engine';
import { condition, eq, presets, type Row, type Rule } from '../src/labs/relations/model';

const bytes = readFileSync(new URL('../src/labs/relations/survey.wasm', import.meta.url));
const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes));
const count = bloodCounter(wasm);
const rows: Row[] = Array.from({length: 257}, (_, i) => ({
  start:i, end:i+1, s:i%13+1, v:i%11+1, i:i%4+1, j:i%8+1,
  p:i%21+1, r:21-i%21, k:i%9, l:i%19, rank:i%7+1, freq:7,
  between:i%3 ? i%8 : undefined,
}));

test('Blood matches every generated word/window trial including zero and universal hits', () => {
  for (const kind of ['word','window'] as const) {
    const trials = hypotheses(kind);
    const actual = count(rows, trials);
    assert.ok(actual);
    assert.deepEqual(actual, trials.map(rules => {
      const results = rows.map(condition(rules));
      return {
        total: results.filter(r => r !== null).length,
        hits: results.filter(Boolean).length,
        first: Math.max(0, results.indexOf(true)),
      };
    }));
    assert.deepEqual(survey(rows,presets[kind],count), survey(rows,presets[kind]));
  }
});

test('missing and zero differ, including a missing operand after an earlier mismatch', () => {
  const row = {start:0, end:1, s:1, v:2, rank:0};
  const data = [row, {...row,between:0}, {...row,v:1,between:0}];
  assert.deepEqual(count(data, [[eq('s','v'),eq('rank','between')]]),
    [{total:2,hits:1,first:2}]);
});

test('unsupported rules, non-integer or oversized values and WebAssembly failure keep the JS path', () => {
  const unsupported: Rule[][] = [[eq('s',0)], [{a:'s',op:'reverse',b:'v'}]];
  for (const trial of unsupported) assert.equal(count(rows,[trial]),undefined);
  for (const s of [-1, 1.5, 2**31, NaN]) {
    assert.equal(count([{...rows[0],s}],[[eq('s','v')]]),undefined);
  }
  const broken = bloodCounter({exports:{__wasm_call_ctors(){},blood_alloc(){throw new Error('OOM');}}});
  assert.deepEqual(survey(rows,presets.word,broken),survey(rows,presets.word));
});
