'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { Result } from '../lib/report/parse';
import { CATEGORIES, META } from '../lib/report/meta';
import { fmtDate, fmtValue, type StoredReport } from '../lib/report/store';
import { rangePosition } from '../lib/report/range-position';
import type { TrendPoint } from '../lib/report/trend';

export const isOut = (r: Result) => r.status === 'low' || r.status === 'high';
const dec = (r: Result) => META[r.code]?.dec ?? 1;
const LABEL = { in: 'Normal', low: 'Low', high: 'High', unknown: 'No range' } as const;

type Show = 'all' | 'out' | 'in' | 'unknown';
type Props = {
  report: StoredReport;
  reports: StoredReport[];
  previous: StoredReport | null;
  active: string;
  historyOf: (r: Result) => TrendPoint[];
  onReport: (id: string) => void;
  onMarker: (code: string) => void;
};

export function rangeText(r: Result) {
  const d = dec(r);
  if (r.low !== null && r.high !== null) return `${fmtValue(r.low, r.unit, d)} – ${fmtValue(r.high, r.unit, d)}`;
  if (r.high !== null) return `below ${fmtValue(r.high, r.unit, d)}`;
  if (r.low !== null) return `above ${fmtValue(r.low, r.unit, d)}`;
  return '—';
}

export function Spark({ points }: { points: TrendPoint[] }) {
  if (points.length < 2) return <span className="ov-dim">One result</span>;
  const v = points.map((p) => p.result.value);
  const lo = Math.min(...v), span = Math.max(...v) - lo;
  const xy = v.map((n, i) => [4 + (i * 82) / (v.length - 1), span ? 24 - ((n - lo) / span) * 18 : 15]);
  const end = xy[xy.length - 1];
  return (
    <svg className="ov-spark" viewBox="0 0 90 30" role="img" aria-label={`${v.length} results, from ${v[0]} to ${v[v.length - 1]}`}>
      <polyline pathLength={1} points={xy.map((p) => p.join(',')).join(' ')} />
      <circle cx={end[0]} cy={end[1]} r="3" />
    </svg>
  );
}

/** Where the value sits: the green zone is the printed range, the marker is the result. */
function RangeBar({ result }: { result: Result }) {
  const at = rangePosition(result);
  if (at === null) return null;
  const left = ((Math.min(1.25, Math.max(-0.25, at)) + 0.25) / 1.5) * 100;
  return <span className="ov-range" aria-hidden="true"><i className={isOut(result) ? 'is-out' : ''} style={{ left: `${left}%` }} /></span>;
}

export default function BloodPanel({ report, reports, previous, active, historyOf, onReport, onMarker }: Props) {
  const [show, setShow] = useState<Show>('all');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const rank = (r: Result) => (isOut(r) ? 0 : r.status === 'unknown' ? 1 : 2);
    return [...report.results].sort((a, b) => rank(a) - rank(b) || CATEGORIES.indexOf(META[a.code]?.cat) - CATEGORIES.indexOf(META[b.code]?.cat));
  }, [report]);
  const count = { all: rows.length, out: rows.filter(isOut).length, in: rows.filter((r) => r.status === 'in').length, unknown: rows.filter((r) => r.status === 'unknown').length };
  const cats = CATEGORIES.filter((c) => rows.some((r) => META[r.code]?.cat === c));
  useEffect(() => { if (cat && !rows.some((r) => META[r.code]?.cat === cat)) setCat(''); }, [rows, cat]);

  const text = q.trim().toLowerCase();
  const visible = rows.filter((r) =>
    (show === 'all' || (show === 'out' ? isOut(r) : r.status === show)) &&
    (!cat || META[r.code]?.cat === cat) &&
    (!text || r.name.toLowerCase().includes(text) || r.code.toLowerCase().includes(text)));

  const before = (r: Result) => previous?.results.find((p) => p.code === r.code && p.unit === r.unit && p.sure);
  const changed = previous ? rows.filter((r) => { const p = before(r); return p && p.status !== r.status; }).length : null;
  const filters: [Show, string][] = [['all', 'All'], ['out', 'Out of range'], ['in', 'Normal'], ...(count.unknown ? [['unknown', 'No range'] as [Show, string]] : [])];
  const reset = () => { setShow('all'); setCat(''); setQ(''); };

  return (
    <section className="ov-card ov-blood" aria-labelledby="ov-blood-title">
      <header className="ov-card-head">
        <h2 id="ov-blood-title">Blood report</h2>
        <div className="ov-head-actions">
          <label className="ov-field"><span className="ov-sr">Report shown</span>
            <select value={report.id} onChange={(e) => onReport(e.target.value)}>
              {[...reports].reverse().map((r) => {
                const out = r.results.filter(isOut).length;
                return <option key={r.id} value={r.id}>{fmtDate(r.date)} · {out ? `${out} out of range` : 'none out of range'}</option>;
              })}
            </select>
          </label>
          <Link href={`/dashboard?report=${encodeURIComponent(report.id)}`} className="ov-btn">Full results</Link>
        </div>
      </header>

      <dl className="ov-tiles">
        <div><dt>Markers read</dt><dd data-count={count.all}>{count.all}</dd></div>
        <div><dt>Normal</dt><dd className="is-in" data-count={count.in}>{count.in}</dd></div>
        <div><dt>Out of range</dt><dd className={count.out ? 'is-out' : ''} data-count={count.out}>{count.out}</dd></div>
        <div><dt>{previous ? `Status changed since ${fmtDate(previous.date)}` : 'Status changed'}</dt><dd>{changed ?? <small>First report</small>}</dd></div>
      </dl>

      <div className="ov-filters">
        <div className="ov-seg" role="group" aria-label="Filter results">
          {filters.map(([key, label]) => <button key={key} type="button" aria-pressed={show === key} onClick={() => setShow(key)}>{label} <span>{count[key]}</span></button>)}
        </div>
        <label className="ov-field"><span className="ov-sr">Test group</span>
          <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All groups</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="ov-field ov-search"><span className="ov-sr">Search markers</span><input type="search" placeholder="Search markers" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>

      {visible.length ? (
        <div className="ov-table">
          <table>
            <thead><tr><th scope="col">Marker</th><th scope="col">Result</th><th scope="col">Range</th><th scope="col">Status</th><th scope="col">Change</th><th scope="col">Trend</th></tr></thead>
            <tbody>
              {visible.map((r) => {
                const p = before(r);
                const diff = p ? Number((r.value - p.value).toFixed(6)) : null;
                return (
                  <tr key={`${r.code}-${r.unit}`} className={r.code === active ? 'is-on' : ''} onClick={() => onMarker(r.code)}>
                    <th scope="row"><button type="button" aria-label={`Show the line chart for ${r.name}`}>{r.name}</button><small>{META[r.code]?.cat}{!r.sure && ' · check this value'}</small></th>
                    <td className="num"><b>{fmtValue(r.value, r.unit, dec(r))}</b> <small>{r.unit}</small></td>
                    <td className="num ov-dim"><RangeBar result={r} />{rangeText(r)}{r.rangeSource === 'typical' && <small>typical adult</small>}</td>
                    <td><span className={`lx-chip ${r.status}`}>{LABEL[r.status]}</span></td>
                    <td className="num ov-dim">{diff === null ? '—' : diff === 0 ? 'Same' : `${diff > 0 ? '▲ +' : '▼ −'}${fmtValue(Math.abs(diff), r.unit, dec(r))}`}</td>
                    <td><Spark points={historyOf(r)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="ov-none" role="status">
          <b>{show === 'out' && !cat && !text ? 'Nothing out of range on this report.' : 'No markers match these filters.'}</b>
          <button type="button" className="ov-text-btn" onClick={reset}>Show all markers</button>
        </div>
      )}
      {report.parserVersion !== 2 && <p className="ov-fine">This report was saved by an older version of the reader. <Link href={`/upload?reread=${encodeURIComponent(report.id)}`}>Read it again</Link> to confirm the values.</p>}
    </section>
  );
}
