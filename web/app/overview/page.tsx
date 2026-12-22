'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AppNav from '../landing/AppNav';
import ResearchResultCard from '../components/ResearchResultCard';
import TrendChart from '../components/TrendChart';
import ReportLine from '../components/ReportLine';
import { useReports } from '../lib/report/store';
import type { Result } from '../lib/report/parse';
import { CATEGORIES, META } from '../lib/report/meta';
import { useProfile } from '../lib/report/profile';
import { markerHistory } from '../lib/report/trend';
import { correlations } from '../lib/report/correlations';
import { standOut } from '../lib/report/stand-out';
import { fmtValue } from '../lib/report/store';
import { gsap, MOTION, useGSAP } from '../landing/gsap';
import BloodPanel, { isOut, rangeText, Spark } from './BloodPanel';
import ScanColumn from './ScanColumn';
import '../landing/landing.css';
import '../landing/app.css';
import './overview.css';

type Details = { name: string; height: string; weight: string };
const DETAIL_KEY = 'hemolens.overview-details.v1';
const empty = { name: '', height: '', weight: '' };

export default function HealthOverview() {
  const reports = useReports();
  const [profile, setProfile] = useProfile();
  const [details, setDetails] = useState<Details>(empty);
  const [draft, setDraft] = useState<Details>(empty);
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('');
  const [edit, setEdit] = useState(false);
  const [message, setMessage] = useState('');
  const [rid, setRid] = useState<string | null>(null);
  const chart = useRef<HTMLElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState('');
  const [samePerson, setSamePerson] = useState(false);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(DETAIL_KEY) ?? '{}');
      const d = { name: typeof raw.name === 'string' ? raw.name.slice(0,80) : '', height: typeof raw.height === 'string' ? raw.height : '', weight: typeof raw.weight === 'string' ? raw.weight : '' };
      setDetails(d); setDraft(d);
    } catch { /* optional local details */ }
  }, []);
  useEffect(() => { if (!edit) { setAge(profile.age?.toString() ?? ''); setSex(profile.sex ?? ''); } }, [profile.age, profile.sex, edit]);

  const report = reports?.find((r) => r.id === rid) ?? reports?.at(-1) ?? null;
  const previous = report && reports ? reports.filter((r) => r.date < report.date).at(-1) ?? null : null;
  const markers = report?.results ?? [];
  const active = markers.find((r) => r.code === selected) ?? markers.find(isOut) ?? markers.find((r) => r.code === 'HGB') ?? markers[0] ?? null;
  const historyOf = useCallback((marker: Result) => markerHistory(reports ?? [], marker, 8), [reports]);
  const history = useMemo(() => (active ? historyOf(active) : []), [active, historyOf]);
  const pairs = useMemo(() => (reports && samePerson ? correlations(reports) : []), [reports, samePerson]);
  const notable = useMemo(() => (report ? standOut(report, previous) : []), [report, previous]);
  const outCount = markers.filter(isOut).length;
  const ranged = markers.filter((r) => r.status !== 'unknown').length;
  const groups = CATEGORIES.map((name) => {
    const rows = markers.filter((r) => META[r.code]?.cat === name);
    return { name, total: rows.length, ranged: rows.filter((r) => r.status !== 'unknown').length, normal: rows.filter((r) => r.status === 'in').length, out: rows.filter(isOut).length };
  }).filter((g) => g.total);
  const models = report?.parserVersion === 2 ? report.analysis?.output.results ?? [] : [];

  function pickMarker(code: string) {
    setSelected(code);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    chart.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }

  const height = Number(details.height), weight = Number(details.weight);
  const bmi = height >= 50 && height <= 250 && weight >= 2 && weight <= 400 ? (weight / (height / 100) ** 2).toFixed(1) : null;

  const step = (by: number) => {
    const i = markers.findIndex((m) => m.code === active?.code);
    setSelected(markers[(i + by + markers.length) % markers.length].code);
  };

  useGSAP(() => {
    if (!report) return;
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      gsap.from('.ov-note-card, .ov-scan, .ov-tiles > div', { y: 16, autoAlpha: 0, duration: 0.6, stagger: 0.05, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
      gsap.utils.toArray<HTMLElement>('.ov-tiles [data-count]', root.current).forEach((el) => {
        const end = Number(el.dataset.count), o = { v: 0 };
        gsap.to(o, { v: end, duration: 0.9, delay: 0.2, ease: 'power2.out', onUpdate: () => { el.textContent = String(Math.round(o.v)); } });
      });
      gsap.fromTo('.ov-spark polyline', { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1, delay: 0.3, stagger: 0.04, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' });
      gsap.from('.ov-spark circle', { autoAlpha: 0, duration: 0.3, delay: 1.2, stagger: 0.04 });
      gsap.from('.ov-range i', { left: '50%', duration: 0.9, delay: 0.3, stagger: 0.03, ease: 'back.out(1.4)' });
      gsap.from('.ov-groups em', { scaleX: 0, transformOrigin: 'left', duration: 0.9, stagger: 0.06, ease: 'power3.out', scrollTrigger: { trigger: '.ov-groups', start: 'top 90%' } });
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [report?.id], revertOnUpdate: true });

  function save(event: React.FormEvent) {
    event.preventDefault();
    const a = age ? Number(age) : undefined, h = draft.height ? Number(draft.height) : undefined, w = draft.weight ? Number(draft.weight) : undefined;
    if ((a !== undefined && (!Number.isInteger(a) || a < 1 || a > 120)) || (h !== undefined && (!Number.isFinite(h) || h < 50 || h > 250)) || (w !== undefined && (!Number.isFinite(w) || w < 2 || w > 400))) { setMessage('Check age, height, and weight are within the ranges shown.'); return; }
    const clean = { name: draft.name.trim().slice(0,80), height: draft.height, weight: draft.weight };
    try { localStorage.setItem(DETAIL_KEY, JSON.stringify(clean)); setProfile({ ...profile, age: a, sex: sex === 'female' || sex === 'male' ? sex : undefined }); setDetails(clean); setEdit(false); setMessage('Details saved in this browser.'); }
    catch { setMessage('Could not save details in this browser.'); }
  }

  return (
    <div ref={root} className="lx lx-app overview">
      <div className="lx-app-bg" aria-hidden="true" />
      <AppNav />
      <main className="ov-wrap">
        <header className="ov-top">
          <h1>{details.name ? `${details.name}’s health overview` : 'Health overview'}</h1>
          <div className="ov-person">
            <span>Age <b>{profile.age ?? '—'}</b></span>
            <span>Sex <b>{profile.sex ?? '—'}</b></span>
            <span>BMI <b>{bmi ?? '—'}</b></span>
            <button type="button" className="ov-btn" aria-expanded={edit} onClick={() => { setDraft(details); setMessage(''); setEdit(!edit); }}>{edit ? 'Cancel' : 'Edit details'}</button>
          </div>
        </header>
        {edit && (
          <section className="ov-card ov-edit">
            <form onSubmit={save} className="ov-form"><label>Name<input maxLength={80} value={draft.name} onChange={e => setDraft({...draft,name:e.target.value})} /></label><label>Age (1–120)<input type="number" min="1" max="120" step="1" value={age} onChange={e => setAge(e.target.value)} /></label><label>Sex used for models<select value={sex} onChange={e => setSex(e.target.value)}><option value="">Not provided</option><option value="female">Female</option><option value="male">Male</option></select></label><label>Height in cm (50–250)<input type="number" min="50" max="250" step="any" value={draft.height} onChange={e => setDraft({...draft,height:e.target.value})} /></label><label>Weight in kg (2–400)<input type="number" min="2" max="400" step="any" value={draft.weight} onChange={e => setDraft({...draft,weight:e.target.value})} /></label><button className="ov-btn is-primary" type="submit">Save details</button></form>
            <p className="ov-fine">Details are optional and stay in this browser. BMI is worked out from the height and weight you enter.</p>
          </section>
        )}
        {message && <p className="ov-message" role="status">{message}</p>}

        {report && (
          <section className="ov-stand" aria-labelledby="ov-stand-title">
            <h2 id="ov-stand-title">
              {outCount ? `${outCount} of ${markers.length} results ${outCount === 1 ? 'is' : 'are'} out of range.` : ranged ? `All ${ranged} results with a range are normal.` : 'No ranges were found on this report.'}
              {notable.length > 0 && <span> {outCount ? 'Start here:' : 'Worth a look:'}</span>}
            </h2>
            {notable.length > 0 && (
              <div className="ov-notes">
                {notable.map(({ result, before, kind, reason }) => {
                  const d = META[result.code]?.dec ?? 1;
                  return (
                    <button key={`${report.id}-${result.code}`} type="button" className={`ov-note-card is-${kind}`} onClick={() => pickMarker(result.code)}>
                      <span className="ov-note-name">{result.name}</span>
                      <span className="ov-note-value"><b>{fmtValue(result.value, result.unit, d)}</b> {result.unit}</span>
                      <span className="ov-note-spark"><Spark points={historyOf(result)} /></span>
                      <span className="ov-note-why">{reason}</span>
                      <small>Range {rangeText(result)}{before !== null && before !== result.value && ` · was ${fmtValue(before, result.unit, d)}`}</small>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <div className="ov-dash">
          <ScanColumn />
          {report && reports ? (
            <div className="ov-main">
              <BloodPanel report={report} reports={reports} previous={previous} active={active?.code ?? ''} historyOf={historyOf} onReport={setRid} onMarker={pickMarker} />
              <section className="ov-card ov-group-card" aria-labelledby="ov-groups-title">
                <h2 id="ov-groups-title">Results by group</h2>
                <ul className="ov-groups">
                  {groups.map((g) => (
                    <li key={g.name}>
                      <span>{g.name}</span><b className={g.out ? 'is-out' : ''}>{g.out ? `${g.out} out of range` : !g.ranged ? 'No range printed' : g.normal === g.total ? 'All normal' : `${g.normal} normal, ${g.total - g.ranged} without a range`}</b>
                      <i aria-hidden="true"><em className="in" style={{ width: `${(g.normal / g.total) * 100}%` }} /><em className="out" style={{ width: `${(g.out / g.total) * 100}%` }} /></i>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          ) : (
            <section className="ov-card ov-blood ov-start">
              <h2>Blood report</h2>
              {reports === null ? <p>Loading your reports…</p> : <><p>Upload a blood report to see your results, filters and line charts here.</p><Link href="/upload" className="ov-btn is-primary">Upload a report</Link></>}
            </section>
          )}
        </div>

        {report && active && (
          <>
            <section className="ov-chart db" ref={chart} aria-labelledby="ov-chart-title">
              <header className="ov-card-head">
                <h2 id="ov-chart-title">{active.name} over time</h2>
                <div className="ov-head-actions ov-stepper">
                <button type="button" className="ov-btn" aria-label="Previous marker" onClick={() => step(-1)}>‹</button>
                <label className="ov-field"><span className="ov-sr">Marker on the chart</span>
                  <select value={active.code} onChange={(e) => setSelected(e.target.value)}>{markers.map((m) => <option key={`${m.code}-${m.unit}`} value={m.code}>{m.name}</option>)}</select>
                </label>
                <button type="button" className="ov-btn" aria-label="Next marker" onClick={() => step(1)}>›</button>
                </div>
              </header>
              {history.length >= 2
                ? <TrendChart key={`${active.code}-${history.length}`} name={active.name} unit={active.unit} decimals={META[active.code]?.dec ?? 1} points={history} onSelect={setRid} />
                : <><p className="ov-fine">Only one saved result for {active.name}, so there is no line over time yet. This shows where every marker on this report sits in its range.</p><ReportLine key={report.id} results={markers} active={active.code} onSelect={setSelected} /></>}
              <p className="ov-fine">Saved reports are not checked for identity. The line only makes sense if they all belong to the same person.</p>
            </section>

            <div className="ov-analysis">
              <section className="ov-card" aria-labelledby="ov-pairs-title">
                <h2 id="ov-pairs-title">Markers that move together</h2>
                <label className="ov-check"><input type="checkbox" checked={samePerson} onChange={(e) => setSamePerson(e.target.checked)} /> My saved reports all belong to the same person.</label>
                {!samePerson ? <p>Confirm this to compare markers across reports.</p>
                  : !pairs.length ? <p>Not enough data yet. This needs two markers measured together on at least five dates, in reports saved by the current reader.</p>
                  : <><ul className="ov-pairs">{pairs.map((p) => <li key={`${p.a}:${p.b}`}><span>{p.a} and {p.b}<small>{p.n} reports</small></span><b className={p.r >= 0 ? 'is-same' : 'is-opposite'}>{p.r > 0 ? '+' : ''}{p.r.toFixed(2)}</b></li>)}</ul><p className="ov-fine">Plus means they rose and fell together, minus means opposite. This does not show a cause or predict disease.</p></>}
              </section>
            <section className="ov-card" aria-labelledby="ov-models-title">
              <h2 id="ov-models-title">Research model scores</h2>
              {models.length ? <div className="ov-models">{models.map((item, i) => <ResearchResultCard key={`${item.model}-${i}`} item={item} />)}</div>
                : report.parserVersion !== 2 ? <p>This report was saved by an older version of the reader. <Link href={`/upload?reread=${encodeURIComponent(report.id)}`}>Read it again</Link> first to get model scores.</p>
                : <p>No model scores for this report. Run them from <Link href={`/dashboard?report=${encodeURIComponent(report.id)}`}>full results</Link>.</p>}
              <p className="ov-fine">Research only. These scores are not validated for patient care, are not a diagnosis and do not predict future disease.</p>
            </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
