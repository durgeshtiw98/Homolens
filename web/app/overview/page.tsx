'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AppNav from '../landing/AppNav';
import ResearchResultCard from '../components/ResearchResultCard';
import TrendChart from '../components/TrendChart';
import { useReports, fmtDate } from '../lib/report/store';
import { useProfile } from '../lib/report/profile';
import { markerHistory } from '../lib/report/trend';
import { correlations } from '../lib/report/correlations';
import { listXrays, type XrayStored } from '../xray/storage';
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
  const [xray, setXray] = useState<XrayStored | null>(null);
  const [xrayError, setXrayError] = useState(false);
  const [selected, setSelected] = useState('');
  const [samePerson, setSamePerson] = useState(false);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(DETAIL_KEY) ?? '{}');
      const d = { name: typeof raw.name === 'string' ? raw.name.slice(0,80) : '', height: typeof raw.height === 'string' ? raw.height : '', weight: typeof raw.weight === 'string' ? raw.weight : '' };
      setDetails(d); setDraft(d);
    } catch { /* optional local details */ }
    let alive = true;
    void listXrays().then(items => { if (alive) setXray(items[0] ?? null); }).catch(() => { if (alive) setXrayError(true); });
    return () => { alive = false; };
  }, []);
  useEffect(() => { if (!edit) { setAge(profile.age?.toString() ?? ''); setSex(profile.sex ?? ''); } }, [profile.age, profile.sex, edit]);

  const latest = reports?.at(-1) ?? null;
  const markers = latest?.parserVersion === 2 ? latest.results.filter(r => r.sure && Number.isFinite(r.value)) : [];
  const active = markers.find(r => r.code === selected) ?? markers[0];
  const history = useMemo(() => active && reports && samePerson ? markerHistory(reports.filter(r => r.parserVersion === 2), active, 20) : [], [reports, active, samePerson]);
  const pairs = useMemo(() => reports && samePerson ? correlations(reports) : [], [reports, samePerson]);
  const height = Number(details.height), weight = Number(details.weight);
  const bmi = height >= 50 && height <= 250 && weight >= 2 && weight <= 400 ? (weight / (height / 100) ** 2).toFixed(1) : null;

  function save(event: React.FormEvent) {
    event.preventDefault();
    const a = age ? Number(age) : undefined, h = draft.height ? Number(draft.height) : undefined, w = draft.weight ? Number(draft.weight) : undefined;
    if ((a !== undefined && (!Number.isInteger(a) || a < 1 || a > 120)) || (h !== undefined && (!Number.isFinite(h) || h < 50 || h > 250)) || (w !== undefined && (!Number.isFinite(w) || w < 2 || w > 400))) { setMessage('Check age, height, and weight are within the ranges shown.'); return; }
    const clean = { name: draft.name.trim().slice(0,80), height: draft.height, weight: draft.weight };
    try { localStorage.setItem(DETAIL_KEY, JSON.stringify(clean)); setProfile({ ...profile, age: a, sex: sex === 'female' || sex === 'male' ? sex : undefined }); setDetails(clean); setEdit(false); setMessage('Details saved in this browser.'); }
    catch { setMessage('Could not save details in this browser.'); }
  }

  return <div className="lx lx-app overview"><div className="lx-app-bg" aria-hidden="true" /><AppNav /><main className="ov-wrap">
    <header className="ov-header"><span className="lx-eyebrow">YOUR INFORMATION · THIS BROWSER</span><h1>Everything in one place<span>.</span></h1><p>Review saved blood reports and X-ray analyses, and explore the CT and MRI research viewers.</p><p className="ov-note">Saved items are not linked to a verified identity. Check that each belongs to the same person before comparing. Research outputs are not diagnoses.</p></header>
    <section className="ov-panel"><div className="ov-title"><div><span className="lx-eyebrow">OPTIONAL DETAILS</span><h2>Profile</h2></div><button type="button" className="ov-link" onClick={() => { setDraft(details); setMessage(''); setEdit(!edit); }}>{edit ? 'Cancel' : 'Edit details'}</button></div>
      {edit ? <form onSubmit={save} className="ov-form"><label>Name<input maxLength={80} value={draft.name} onChange={e => setDraft({...draft,name:e.target.value})} /></label><label>Age (1–120)<input type="number" min="1" max="120" step="1" value={age} onChange={e => setAge(e.target.value)} /></label><label>Sex used for models<select value={sex} onChange={e => setSex(e.target.value)}><option value="">Not provided</option><option value="female">Female</option><option value="male">Male</option></select></label><label>Height in cm (50–250)<input type="number" min="50" max="250" step="any" value={draft.height} onChange={e => setDraft({...draft,height:e.target.value})} /></label><label>Weight in kg (2–400)<input type="number" min="2" max="400" step="any" value={draft.weight} onChange={e => setDraft({...draft,weight:e.target.value})} /></label><button className="ov-primary" type="submit">Save details</button></form> : <div className="ov-vitals"><div><span>Name</span><strong>{details.name || 'Not provided'}</strong></div><div><span>Age</span><strong>{profile.age ?? '—'}</strong></div><div><span>Sex for models</span><strong>{profile.sex ?? '—'}</strong></div><div><span>BMI</span><strong>{bmi ?? '—'}</strong></div></div>}
      <p className="ov-muted">Details are optional and stored in this browser. BMI is calculated from the height and weight you enter; it is not a diagnosis.</p>{message && <p role="status">{message}</p>}
    </section>
    <section><span className="lx-eyebrow">SAVED RESULTS AND RESEARCH</span><h2>Explore by type</h2><div className="ov-grid">
      <article className="ov-panel"><h3>Blood reports</h3><p>{reports === null ? 'Loading…' : latest ? `${reports.length} saved · latest ${fmtDate(latest.date)}` : 'No blood reports saved.'}</p><Link href={latest ? '/dashboard' : '/upload'}>{latest ? 'View blood results' : 'Upload a report'} ↗</Link></article>
      <article className="ov-panel"><h3>Chest X-ray</h3><p>{xrayError ? 'Saved analyses are unavailable.' : xray ? `Latest saved model output: ${xray.result.classification}` : 'No saved X-ray analysis.'}</p>{xray && <p className="ov-muted">Research model output; identity not verified and not a diagnosis.</p>}<Link href="/xray">Open X-ray analysis ↗</Link></article>
      <article className="ov-panel"><h3>CT scan</h3><p>Public research sample. Personal CT uploads are not available.</p><Link href="/ct">Explore CT viewer ↗</Link></article>
      <article className="ov-panel"><h3>MRI / fMRI</h3><p>Public MRI template. Personal uploads and fMRI overlays are not available.</p><Link href="/mri">Explore MRI viewer ↗</Link></article>
    </div></section>
    <section className="ov-panel"><span className="lx-eyebrow">BLOOD REPORT HISTORY</span><h2>See how a marker changes</h2><label className="ov-check"><input type="checkbox" checked={samePerson} onChange={e => setSamePerson(e.target.checked)} /> I have checked that the saved blood reports I want to compare belong to the same person.</label><p className="ov-muted">Only confirmed values with matching units are compared. Reports saved before the unit-reader fixes are excluded.</p>
      {samePerson && active ? <><label className="ov-select">Marker<select value={active.code} onChange={e => setSelected(e.target.value)}>{markers.map(m => <option key={`${m.code}-${m.unit}`} value={m.code}>{m.name} · {m.unit}</option>)}</select></label>{history.length >= 2 ? <TrendChart key={active.code} name={active.name} unit={active.unit} decimals={2} points={history} onSelect={id => { window.location.href = `/dashboard?report=${encodeURIComponent(id)}`; }} /> : <p>Add another report with this marker and matching units to see a line chart.</p>}</> : <p>{samePerson ? 'No confirmed values available. Upload and review a blood report first.' : 'Confirm the saved reports belong together to view trends.'}</p>}
    </section>
    <section className="ov-panel"><span className="lx-eyebrow">EXPLORATORY BLOOD DATA</span><h2>How markers move together</h2><p>Correlations compare two blood values measured in the same report across at least five distinct report dates. They are descriptive, can be unstable in small samples, and do not establish a cause or predict disease.</p>{samePerson && pairs.length ? <div className="ov-table-wrap"><table><thead><tr><th scope="col">Marker pair</th><th scope="col">Correlation</th><th scope="col">Reports</th></tr></thead><tbody>{pairs.map(p => <tr key={`${p.a}:${p.b}`}><td>{p.a} / {p.b}</td><td><span className="ov-heat" style={{background: p.r >= 0 ? `rgba(255, 83, 104, ${.12 + Math.abs(p.r)*.38})` : `rgba(81, 179, 203, ${.12 + Math.abs(p.r)*.38})`}}>{p.r.toFixed(2)}</span></td><td>{p.n}</td></tr>)}</tbody></table><p className="ov-muted">Red: values moved in the same direction; blue: opposite directions. Only the first 12 marker pairs alphabetically are shown. No CT, MRI, or X-ray values are included.</p></div> : <p>{samePerson ? 'Not enough comparable paired blood results yet.' : 'Confirm the saved reports belong together to see comparisons.'}</p>}</section>
    <section className="ov-panel"><span className="lx-eyebrow">RESEARCH MODEL OUTPUTS</span><h2>Available model results</h2><p>These scores estimate the model’s defined test outcome; they do not predict what disease a person will develop. They are unvalidated for patient care and may be unreliable with missing inputs.</p>{latest?.parserVersion !== 2 && latest ? <p>Re-upload and review this older report before using saved model results.</p> : latest?.analysis?.output.results.length ? <div className="ov-models">{latest.analysis.output.results.map((item,i)=><ResearchResultCard key={`${item.model}-${i}`} item={item} />)}</div> : <p>No saved research model output for the latest report. Open the blood results page to review available options.</p>}<p className="ov-note">No validated heart-disease, future kidney-disease, or cross-modality prediction is available here. CT and MRI samples are not used as personal data.</p></section>
  </main></div>;
}
