// Time the automatic word/window surveys, including packing, copying and sorting.
// Both implementations receive the same rows. Indexing and UI time are excluded.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import hafs from '../src/data/quranCorpus.json';
import warsh from '../src/data/madani/quranCorpus_madani.json';
import type { QuranSurahCorpus } from '../src/types';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { buildPassageIndex } from '../src/labs/passages/passageIndex';
import { bloodCounter, type CountTrials } from '../src/labs/relations/bloodSurvey';
import { observations } from '../src/labs/relations/observations';
import { survey, series } from '../src/labs/relations/engine';

const bytes = readFileSync(new URL('../src/labs/relations/survey.wasm',import.meta.url));
const moduleWasm = new WebAssembly.Module(bytes);
const queries = series.filter(q => q.kind === 'window' || q.kind === 'word');
const median = (times: number[]) => [...times].sort((a,b) => a-b)[Math.floor(times.length/2)];

for (const [reading, corpus] of Object.entries({hafs,warsh})) {
  const index = buildPassageIndex(corpus as QuranSurahCorpus[], BASELINE_STANDARD_PROFILE);
  const counter = bloodCounter(new WebAssembly.Instance(moduleWasm));
  let calls = 0;
  const checked: CountTrials = (rows,trials) => {
    const counts = counter(rows,trials);
    assert.ok(counts, 'Benchmark must not fall back to JavaScript');
    calls++;
    return counts;
  };
  const ts: number[] = [], blood: number[] = [];
  for (let round = 0; round < 4; round++) {
    const table = observations(index);
    const elapsed = [0,0];
    let tested = 0, findings = 0;
    for (const q of queries) {
      const rows = table(q);
      const run = (mode: number) => {
        const start = performance.now();
        const batch = survey(rows,q,mode ? checked : undefined);
        elapsed[mode] += performance.now() - start;
        return batch;
      };
      const first = run(round%2);
      assert.deepEqual(run(1-round%2),first);
      tested += first.tested;
      findings += first.findings.length;
    }
    assert.equal(calls, queries.length*(round+1));
    if (round === 0) {
      console.log(reading, {batches:queries.length, tested, findings, parity:true});
      continue; // warm-up
    }
    ts.push(elapsed[0]);
    blood.push(elapsed[1]);
    console.log('round',round,'TS / Blood (ms)',...elapsed.map(Math.round));
  }
  console.log('median (ms)',Math.round(median(ts)),Math.round(median(blood)),
    'speedup', (median(ts)/median(blood)).toFixed(2)+'x');
}
