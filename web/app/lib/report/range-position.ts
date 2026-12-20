import type { Result } from './parse';

/** Normalize only confirmed values with a two-sided range printed on the report. */
export function rangePosition(result: Result): number | null {
  if (!result.sure || result.rangeSource !== 'report' || result.low === null || result.high === null || result.high <= result.low || !Number.isFinite(result.value)) return null;
  return (result.value - result.low) / (result.high - result.low);
}
