import type { Metric, Row, Rule } from './model';

type Count = { total: number; hits: number; first: number };
export type CountTrials = (rows: Row[], trials: Rule[][]) => Count[] | undefined;

// ABI of native/relations/survey.blood. Each slice takes a byte pointer and
// an element count. No Quran text or JS objects cross the Wasm boundary.
interface SurveyExports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors(): void;
  blood_alloc(bytes: number, alignment: number): number;
  blood_free(ptr: number, bytes: number): void;
  survey(a: number, nA: number, b: number, nB: number, c: number, nC: number,
         d: number, nD: number, e: number, nE: number, op: number, out: number, size: number): void;
}

// Only accelerate the rule shapes generated for word positions and windows.
// A future rule outside this subset must use the original evaluator.
function encode([r, next, ...rest]: Rule[]) {
  if (!r || rest.length || typeof r.b !== 'string') return;
  if (next && (next.op !== 'eq' || typeof next.b !== 'string')) return;
  const op = r.op === 'eq' ? 0 : r.op === 'sum' ? 1 : r.op === 'diff' ? 2 : -1;
  if (op < 0 || (op !== 0 && typeof r.c !== 'string')) return;
  const c = op && typeof r.c === 'string' ? r.c : r.b;
  const e = next && typeof next.b === 'string' ? next.b : r.a;
  return { op, columns: [r.a, r.b, c, next?.a ?? r.a, e] };
}

function evaluate(wasm: SurveyExports, rows: Row[], trials: Rule[][]) {
  const n = rows.length;
  if (!n) return;
  const offsets = new Map<Metric, number>();
  const plan = [];
  for (const rules of trials) {
    const spec = encode(rules);
    if (!spec) return;
    const args = spec.columns.map(key => {
      if (!offsets.has(key)) offsets.set(key, offsets.size * n);
      return offsets.get(key)!;
    });
    plan.push({ op: spec.op, args });
  }

  // Pack each distinct metric once per batch, with three trailing result words.
  const size = offsets.size * n;
  const bytes = (size + 3) * 4;
  if (bytes > 0x7fffffff) return;
  const ptr = wasm.blood_alloc(bytes, 16) >>> 0;
  if (!ptr) return;
  try {
    const data = new Uint32Array(wasm.memory.buffer, ptr, size + 3);
    for (const [key, offset] of offsets) {
      for (let i = 0; i < n; i++) {
        const v = rows[i][key];
        if (v == null) data[offset + i] = 0xffffffff;
        else if (Number.isInteger(v) && v >= 0 && v <= 0x7fffffff) data[offset + i] = v;
        else return;
      }
    }
    const counts: Count[] = [];
    for (const {op, args} of plan) {
      const [a,b,c,d,e] = args.map(offset => ptr + 4 * offset);
      wasm.survey(a,n,b,n,c,n,d,n,e,n,op,ptr + 4 * size,3);
      const total = data[size], hits = data[size + 1], first = data[size + 2];
      if (total > n || hits > total || first >= n) return;
      counts.push({ total, hits, first });
    }
    return counts;
  } finally {
    wasm.blood_free(ptr, bytes);
  }
}

export function bloodCounter(instance: WebAssembly.Instance): CountTrials {
  const wasm = instance.exports as unknown as SurveyExports;
  wasm.__wasm_call_ctors();
  let failed = false;
  return (rows, trials) => {
    if (failed) return;
    try {
      return evaluate(wasm, rows, trials);
    } catch {
      // A trapped instance cannot be relied on for subsequent batches.
      failed = true;
      return;
    }
  };
}
