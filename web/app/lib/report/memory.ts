import type { Result } from './parse';
import type { StoredReport } from './store';
import { markerHistory, type TrendPoint } from './trend';

export type MemorySeries = { key: string; marker: Result; points: TrendPoint[] };

/** Group confirmed measurements by marker and unit; never synthesize missing results. */
export function memorySeries(reports: StoredReport[]): MemorySeries[] {
  const markers = new Map<string, Result>();
  for (const report of [...reports].reverse()) {
    for (const marker of report.results) {
      if (!marker.sure || !Number.isFinite(marker.value) || !marker.unit) continue;
      const key = JSON.stringify([marker.code, marker.unit]);
      if (!markers.has(key)) markers.set(key, marker);
    }
  }
  return [...markers.entries()].map(([key, marker]) => ({ key, marker, points: markerHistory(reports, marker) }))
    .sort((a, b) => Number(b.points.length >= 2) - Number(a.points.length >= 2) || Number(b.marker.code === 'VITD') - Number(a.marker.code === 'VITD'));
}
