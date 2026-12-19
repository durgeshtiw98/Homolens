'use client';
// Saved reports live only in this browser's localStorage.
import { useEffect, useState } from 'react';
import type { Result } from './parse';

export type StoredReport = {
  id: string;
  fileName: string;
  date: string; // YYYY-MM-DD, report collection date
  savedAt: string;
  results: Result[];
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

export function saveReport(r: Omit<StoredReport, 'id' | 'savedAt'>): StoredReport {
  const full: StoredReport = { ...r, id: Math.random().toString(36).slice(2, 10), savedAt: new Date().toISOString() };
  write([...loadReports(), full]);
  return full;
}

export function deleteReport(id: string) {
  write(loadReports().filter((r) => r.id !== id));
}

export function clearReports() {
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
