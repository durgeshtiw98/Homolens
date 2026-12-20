import type { StoredReport } from './store';
import type { Result } from './parse';

const PRIORITY = ['VITD', 'FERR', 'HGB', 'GLU_F', 'HBA1C', 'CHOL', 'CREA'];
const usable = (result: Result) => result.sure && Number.isFinite(result.value);

/** Select real, confirmed values shared by the displayed reports when possible. */
export function comparisonReports(reports: StoredReport[]) {
  const selected = [...reports].sort((a, b) => a.date.localeCompare(b.date) || a.savedAt.localeCompare(b.savedAt)).slice(-3);
  const common = selected.length ? selected[0].results.filter(usable).filter(first => selected.every(report => report.results.some(result => result.code === first.code && result.unit === first.unit && usable(result)))).map(result => result.code) : [];
  const order = (a: string, b: string) => {
    const ai = PRIORITY.indexOf(a), bi = PRIORITY.indexOf(b);
    return (ai === -1 ? PRIORITY.length : ai) - (bi === -1 ? PRIORITY.length : bi) || a.localeCompare(b);
  };
  const shared = [...new Set(common)].sort(order).slice(0, 2);
  return selected.map((report, index) => {
    const results = report.results.filter(usable);
    const assessed = results.filter(result => ['in', 'low', 'high'].includes(result.status));
    const markers = shared.length ? shared.flatMap(code => results.find(result => result.code === code) ?? []) : [...results].sort((a, b) => order(a.code, b.code)).slice(0, 2);
    return { report, markers, inRange: assessed.filter(result => result.status === 'in').length, assessed: assessed.length, outside: assessed.filter(result => result.status === 'low' || result.status === 'high').length, unknown: results.length - assessed.length, latest: index === selected.length - 1, shared: shared.length > 0 };
  });
}
