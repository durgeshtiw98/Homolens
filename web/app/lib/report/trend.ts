import type { Result } from './parse';
import type { StoredReport } from './store';

export type TrendPoint = { id: string; date: string; fileName: string; result: Result };

/** Use confirmed, comparable values only. Never fill missing history with example data. */
export function markerHistory(reports: StoredReport[], marker: Result, limit = 5): TrendPoint[] {
  return reports.flatMap(report => {
    const result = report.results.find(item => item.code === marker.code && item.unit === marker.unit && item.sure && Number.isFinite(item.value));
    return result ? [{ id: report.id, date: report.date, fileName: report.fileName, result }] : [];
  }).sort((a,b) => a.date.localeCompare(b.date))
    // The same report saved twice would draw the same point twice: identical values on one date count once.
    .filter((p, i, all) => all.findIndex(o => o.date === p.date && o.result.value === p.result.value) === i)
    .slice(-limit);
}

export function chartDomain(points: TrendPoint[]): { min: number; max: number } {
  const values = points.map(point => point.result.value);
  if (!values.length) return { min: 0, max: 1 };
  const reference = points[points.length - 1].result;
  if (reference.rangeSource === 'report') {
    if (reference.low !== null && Number.isFinite(reference.low)) values.push(reference.low);
    if (reference.high !== null && Number.isFinite(reference.high)) values.push(reference.high);
  }
  const low = Math.min(...values), high = Math.max(...values);
  const pad = Math.max((high - low) * .12, Math.abs(high) * .04, .1);
  return { min: low >= 0 ? Math.max(0, low - pad) : low - pad, max: high + pad };
}

/** Keep axis labels distinct even for small ranges, and avoid negative zero. */
export function axisLabels(min: number, max: number, minimumDecimals: number): string[] {
  const values = [0, 1, 2, 3].map(i => max - (max - min) * i / 3);
  for (let decimals = Math.max(0, minimumDecimals); decimals <= 10; decimals++) {
    const labels = values.map(value => {
      const rounded = Number(value.toFixed(decimals));
      return (Object.is(rounded, -0) ? 0 : rounded).toLocaleString(undefined, { maximumFractionDigits: decimals });
    });
    if (new Set(labels).size === labels.length) return labels;
  }
  return values.map(value => value.toExponential(3));
}
