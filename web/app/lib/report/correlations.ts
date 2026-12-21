import type { StoredReport } from './store';

export type Correlation = { a: string; b: string; n: number; r: number };

/** Exploratory within-report association only; never infer clinical risk. */
export function correlations(reports: StoredReport[]): Correlation[] {
  // Multiple reports on one date cannot be treated as independent time points.
  const byDate = new Map<string, StoredReport[]>();
  for (const report of reports) {
    if (report.parserVersion !== 2 || !/^\d{4}-\d{2}-\d{2}$/.test(report.date)) continue;
    const group = byDate.get(report.date) ?? [];
    group.push(report); byDate.set(report.date, group);
  }
  const rows = [...byDate.values()].filter(group => group.length === 1).map(group => group[0]);
  const markers = new Map<string, string>();
  for (const report of rows) for (const r of report.results) {
    if (r.sure && Number.isFinite(r.value) && r.unit) markers.set(`${r.code}\0${r.unit}`, r.name);
  }
  const candidates = [...markers.keys()].sort();
  const output: Correlation[] = [];
  for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
    const [ac, au] = candidates[i].split('\0'), [bc, bu] = candidates[j].split('\0');
    if (ac === bc) continue;
    const values: [number, number][] = [];
    for (const report of rows) {
      const a = report.results.filter(r => r.code === ac && r.unit === au && r.sure && Number.isFinite(r.value));
      const b = report.results.filter(r => r.code === bc && r.unit === bu && r.sure && Number.isFinite(r.value));
      if (a.length === 1 && b.length === 1) values.push([a[0].value, b[0].value]);
    }
    if (values.length < 5) continue;
    const ma = values.reduce((s, v) => s + v[0], 0) / values.length;
    const mb = values.reduce((s, v) => s + v[1], 0) / values.length;
    const numerator = values.reduce((s, v) => s + (v[0] - ma) * (v[1] - mb), 0);
    const va = values.reduce((s, v) => s + (v[0] - ma) ** 2, 0);
    const vb = values.reduce((s, v) => s + (v[1] - mb) ** 2, 0);
    if (!va || !vb) continue;
    const r = numerator / Math.sqrt(va * vb);
    if (Number.isFinite(r)) output.push({ a: `${markers.get(candidates[i])} (${au})`, b: `${markers.get(candidates[j])} (${bu})`, n: values.length, r: Math.max(-1, Math.min(1, r)) });
  }
  return output.sort((a, b) => a.a.localeCompare(b.a) || a.b.localeCompare(b.b)).slice(0, 12);
}
