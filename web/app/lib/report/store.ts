'use client';
// Saved reports live only in this browser's localStorage.
import { useEffect, useState } from 'react';
import type { Result } from './parse';
import { clearReportFiles, deleteReportFile } from './files';

export type ResearchContribution = { feature: string; value: number; log_odds_contribution: number };
export type ResearchPrediction = { model: string; test: string; status: 'research_prediction' | 'skipped' | 'insufficient_data'; probability?: number; reason?: string; feature_contributions?: ResearchContribution[]; model_version?: string; limited?: boolean; missing_inputs?: string[] };
export type ResearchOutput = { disclaimers: string[]; results: ResearchPrediction[] };

export type StoredReport = {
  id: string;
  fileName: string;
  date: string; // YYYY-MM-DD, report collection date
  savedAt: string;
  parserVersion?: number; // absent on reports saved before the unit-reader fixes
  results: Result[];
  analysis?: { output: ResearchOutput; savedAt: string };
};

const KEY = 'hemolens.reports.v1';
const EVT = 'hemolens:reports';

export function loadReports(): StoredReport[] {
  if (typeof window === 'undefined') return [];
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as StoredReport[]).sort((a, b) => a.date.localeCompare(b.date)) : [];
  } catch {
    return [];
  }
}

function write(list: StoredReport[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVT));
}

export function saveReport(r: Omit<StoredReport, 'id' | 'savedAt'>, id = crypto.randomUUID()): StoredReport {
  const full: StoredReport = { ...r, id, savedAt: new Date().toISOString() };
  write([...loadReports(), full]);
  return full;
}

/** Update a saved report in place after its original file was read and checked again. */
export function replaceReport(id: string, next: Pick<StoredReport, 'date' | 'results' | 'parserVersion'>) {
  const reports = loadReports();
  const old = reports.find((r) => r.id === id);
  if (!old) throw new Error('Report not found.');
  const key = (list: Result[]) => list.map((r) => `${r.code}|${r.value}|${r.unit}`).sort().join();
  const { analysis, ...rest } = old;
  // Model scores belong to the exact values they were made from.
  const same = key(old.results) === key(next.results);
  write(reports.map((r) => (r.id === id ? { ...rest, ...next, ...(same && analysis ? { analysis } : {}) } : r)));
}

export async function deleteReport(id: string) {
  await deleteReportFile(id);
  write(loadReports().filter((r) => r.id !== id));
}

export function saveReportAnalysis(id: string, output: ResearchOutput) {
  const reports = loadReports();
  if (!reports.some(report => report.id === id)) throw new Error('Report not found.');
  write(reports.map(report => report.id === id ? { ...report, analysis: { output, savedAt: new Date().toISOString() } } : report));
}

export function clearReportAnalysis(id: string) {
  const reports = loadReports();
  write(reports.map(report => { if (report.id !== id) return report; const { analysis: _analysis, ...rest } = report; return rest; }));
}

export async function clearReports() {
  await clearReportFiles();
  write([]);
}

/** Reports sorted oldest to newest; `null` until loaded on the client. */
export function useReports(): StoredReport[] | null {
  const [list, setList] = useState<StoredReport[] | null>(null);
  useEffect(() => {
    const sync = () => setList(loadReports());
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return list;
}

export function fmtDate(iso: string) {
  const d = new Date(iso + 'T00:00:00');
  return isNaN(+d) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtValue(v: number, unit: string, dec = 1) {
  if (unit === '/uL' && v >= 1000 && Number.isInteger(v)) return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
  // Preserve entered fractional results even when the catalog's preferred display precision is 0.
  return v.toLocaleString(undefined, { maximumFractionDigits: Number.isInteger(v) ? dec : Math.max(dec, 3), minimumFractionDigits: 0 });
}
