import type { Result } from './parse';
import type { StoredReport } from './store';
import { rangePosition } from './range-position';

export type StandOut = { result: Result; before: number | null; kind: 'out' | 'edge' | 'moved'; reason: string };

const EDGE = 0.2; // inside the range, but within this share of its width from a limit
const MOVED = 0.25; // changed by at least this share of the range width since the previous report

/**
 * The few results worth reading first, in plain words. These are reading aids based on the
 * range printed on the report, not clinical thresholds: never word them as risk or advice.
 */
export function standOut(report: StoredReport, previous: StoredReport | null, limit = 3): StandOut[] {
  const found: (StandOut & { rank: number })[] = [];
  for (const result of report.results) {
    if (!result.sure || !Number.isFinite(result.value)) continue;
    const old = previous?.results.find((p) => p.code === result.code && p.unit === result.unit && p.sure && Number.isFinite(p.value));
    const before = old ? old.value : null;
    const at = rangePosition(result);

    if (result.status === 'low' || result.status === 'high') {
      const far = at === null ? 0 : at < 0 ? -at : at - 1;
      const side = result.status === 'low' ? 'Below' : 'Above';
      found.push({ result, before, kind: 'out', reason: `${side} the ${result.rangeSource === 'typical' ? 'typical adult' : 'printed'} range`, rank: 100 + far });
      continue;
    }
    if (at === null) continue;
    const shift = before === null || result.low === null || result.high === null ? 0 : (result.value - before) / (result.high - result.low);
    const edge = Math.min(at, 1 - at);
    if (edge <= EDGE) {
      found.push({ result, before, kind: 'edge', reason: `Normal, near the ${at < 0.5 ? 'low' : 'high'} end`, rank: 10 + (EDGE - edge) });
    } else if (Math.abs(shift) >= MOVED) {
      found.push({ result, before, kind: 'moved', reason: `Normal, ${shift > 0 ? 'up' : 'down'} since last report`, rank: Math.abs(shift) });
    }
  }
  found.sort((a, b) => b.rank - a.rank);
  return found.slice(0, limit).map(({ rank: _rank, ...item }) => item);
}
