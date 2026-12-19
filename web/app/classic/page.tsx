'use client';

import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { Beam, DropIcon, INK, LogoMark, Page, Wordmark, darkPill, eyebrow, flipCase, flipTile, h2Style } from '../components/hemolens';

const M = [
  { code: 'HGB', name: 'Hemoglobin', value: '13.8', unit: 'g/dL', range: '13.0 to 17.0', status: 'Normal', note: 'Hemoglobin carries oxygen in your blood. Your level is inside the typical adult range, so this marker alone shows no sign of anemia.' },
  { code: 'WBC', name: 'White blood cells', value: '7,200', unit: '/µL', range: '4,000 to 10,000', status: 'Normal', note: 'White blood cells fight infection. Your count is in range, so this marker shows no sign of an active infection.' },
  { code: 'LDL', name: 'LDL cholesterol', value: '98', unit: 'mg/dL', range: 'below 100', status: 'Normal', note: 'LDL is the cholesterol linked to artery buildup. Yours is at the optimal level. Balanced meals and regular activity help keep it there.' },
  { code: 'TSH', name: 'Thyroid (TSH)', value: '2.8', unit: 'µIU/mL', range: '0.35 to 4.94', status: 'Normal', note: 'TSH shows how hard your thyroid is working. Your result is inside the reference range.' },
  { code: 'B12', name: 'Vitamin B12', value: '210', unit: 'pg/mL', range: '211 to 911', status: 'Low', note: 'Vitamin B12 supports nerves and red blood cells. Your level is just under the lower limit, which can happen with diets low in animal products. Ask your doctor about food sources or supplements.' },
  { code: 'VTD', name: 'Vitamin D', value: '18.5', unit: 'ng/mL', range: '30 to 100', status: 'Low', note: 'Vitamin D supports bones and immunity. Your level is below the usual range. Your doctor can advise on sunlight, food and supplements.' },
];

const STEPS: [string, string, string][] = [
  ['1', 'Upload', 'Drop a PDF or a photo of your report. Indian and international lab formats are supported.'],
  ['2', 'Read every marker', 'Hemolens finds each test with its value, unit and reference range, then flags anything outside the range.'],
  ['3', 'Understand and track', 'Get plain-language notes for each marker.'],
];

const CATEGORIES: [string, string, string[]][] = [
  ['Blood count', '12 markers', ['Hemoglobin', 'WBC', 'Platelets', 'ESR']],
  ['Metabolic', '2 markers', ['Fasting glucose', 'HbA1c']],
  ['Lipids', '5 markers', ['LDL', 'HDL', 'Triglycerides']],
  ['Liver', '4 markers', ['SGOT', 'SGPT', 'Bilirubin']],
  ['Kidney', '3 markers', ['Creatinine', 'Urea', 'Uric acid']],
  ['Thyroid', '1 marker', ['TSH']],
  ['Vitamins', '3 markers', ['Vitamin D', 'Vitamin B12', 'Calcium']],
];

// [name, value, bandLeft, bandWidth, dotLeft, status]
const TEASER: [string, string, string, string, string, 'Normal' | 'Low'][] = [
  ['Hemoglobin', '13.8', '27%', '46%', '52%', 'Normal'],
  ['LDL cholesterol', '98', '0', '62%', '60%', 'Normal'],
  ['Vitamin D', '18.5', '27%', '46%', '16%', 'Low'],
  ['Vitamin B12', '210', '27%', '46%', '26%', 'Low'],
];

const section: CSSProperties = { position: 'relative', maxWidth: 1360, margin: '0 auto', boxSizing: 'border-box' };
const glass = (radius: number, padding: number, shadow: string, from = '.9', to = '.75'): CSSProperties => ({
  boxSizing: 'border-box',
  padding,
  borderRadius: radius,
  background: `linear-gradient(145deg,rgba(255,255,255,${from}),rgba(228,228,238,${to}))`,
  border: '1.5px solid rgba(255,255,255,.95)',
  boxShadow: shadow,
});
const subCard: CSSProperties = {
  boxSizing: 'border-box',
  width: 340,
  height: 112,
  padding: '16px 20px',
  borderRadius: 24,
  background: 'linear-gradient(145deg,rgba(255,255,255,.75),rgba(214,213,226,.6))',
  border: '1px solid rgba(255,255,255,.9)',
  boxShadow: '0 8px 16px rgba(60,50,120,.15), inset 0 1px 0 #FFFFFF',
  transform: 'translateZ(8px)',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};
const teaserGrid: CSSProperties = { display: 'grid', gridTemplateColumns: '1.4fr .8fr 1.6fr 90px', gap: 12 };
const body15: CSSProperties = { margin: 0, fontSize: 15, lineHeight: 1.6, color: '#46445F' };
const h3Style: CSSProperties = { margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' };

function tabStyle(active: boolean): CSSProperties {
  return {
    flex: 1,
    height: 48,
    border: 0,
    borderRadius: 999,
    cursor: 'pointer',
    fontSize: 15,
    fontWeight: 600,
    background: active ? INK : 'linear-gradient(145deg,#FFFFFF,#E4E3EE)',
    color: active ? '#FFFFFF' : '#2A2842',
    boxShadow: active ? '0 8px 14px rgba(20,15,60,.4)' : '0 4px 8px rgba(60,50,120,.15)',
  };
}

export default function ClassicLanding() {
  const [mi, setMi] = useState(0);
  const [tab, setTab] = useState(0);
  const [analyzed, setAnalyzed] = useState(false);
  const [flip, setFlip] = useState(false);

  const m = M[mi];
  const low = m.status !== 'Normal';
  const chipBg = low ? '#FCE3BD' : '#D6F1E1';
  const chipFg = low ? '#7A3300' : '#14532D';
  const flipAnim = flip ? 'flipA' : 'flipB';
  const barText = analyzed ? 'Analysis complete' : tab === 0 ? 'Slide to Analyze Report' : 'Slide to Explain Result';

  return (
    <Page minHeight={880}>
      <Beam left="38%" width={240} alpha={0.8} blur={12} />
      <Beam left="62%" width={150} alpha={0.6} blur={10} />

      <div style={{ ...section, padding: '28px 48px 0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <LogoMark />
          <Wordmark />
        </div>
        <nav style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 28, fontSize: 15, fontWeight: 500 }}>
          <a href="#how" style={{ textDecoration: 'none' }}>How it works</a>
          <a href="#markers" style={{ textDecoration: 'none' }}>Markers</a>
          <Link href="/dashboard" style={{ textDecoration: 'none' }}>Dashboard</Link>
          <a href="#privacy" style={{ textDecoration: 'none' }}>Privacy</a>
          <Link href="/upload" style={{ textDecoration: 'none', background: INK, color: '#FFFFFF', padding: '12px 22px', borderRadius: 999, minHeight: 20 }}>Upload report</Link>
        </nav>
      </div>

      <div style={{ ...section, padding: '24px 48px 56px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 24 }}>
        <div style={{ flex: '1 1 440px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#4A3AB5', background: 'rgba(255,255,255,.75)', border: '1px solid rgba(124,92,255,.25)', padding: '8px 14px', borderRadius: 999 }}>AI blood report analysis</div>
          <h1 style={{ margin: 0, fontSize: 60, lineHeight: 1.04, fontWeight: 600, letterSpacing: '-0.03em', color: INK }}>Understand your blood report in seconds.</h1>
          <p style={{ margin: 0, fontSize: 18, lineHeight: 1.55, color: '#46445F', maxWidth: 480 }}>Upload any lab report. Hemolens reads every marker, compares it with the reference range, and explains the result in plain language.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link href="/upload" style={darkPill}>Upload report</Link>
            <Link href="/dashboard" style={{ textDecoration: 'none', background: 'rgba(255,255,255,.8)', color: INK, fontWeight: 600, fontSize: 16, padding: '16px 28px', borderRadius: 999, border: '1px solid rgba(21,19,43,.15)' }}>See a sample</Link>
          </div>

          <div style={{ maxWidth: 480, boxSizing: 'border-box', background: 'rgba(255,255,255,.72)', border: '1px solid rgba(255,255,255,.95)', borderRadius: 24, padding: 22, boxShadow: '0 18px 40px rgba(60,50,120,.12)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#55536B', textTransform: 'uppercase', letterSpacing: '.08em' }}>AI summary</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#55536B' }}>{mi + 1} of {M.length}</span>
            </div>
            {analyzed ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em' }}>{m.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, padding: '5px 12px', borderRadius: 999, background: chipBg, color: chipFg }}>{m.status}</span>
                </div>
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: '#34324A' }}>{m.note}</p>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: '#46445F' }}>Slide the bar on the tile to see what this marker means. Use the swap button to move through your markers.</p>
            )}
            <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.5, color: '#5A5873' }}>For information only. This is not a medical diagnosis. Please talk to your doctor about your results.</p>
          </div>
        </div>

        <div className="scene" style={{ flex: '1 1 560px', minWidth: 0, height: 700, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', perspective: 1800 }}>
          <div className="stage" style={{ position: 'relative', width: 440, height: 590, transformStyle: 'preserve-3d', transform: 'rotateX(56deg) rotateZ(-34deg)' }}>
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 40, background: 'rgba(40,30,110,.42)', filter: 'blur(30px)', transform: 'translateZ(-90px) translate(70px,50px)' }} />
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 40, background: 'linear-gradient(135deg,#6D5BFF,#9FB0FF)', transform: 'translateZ(-22px)', boxShadow: '0 0 80px rgba(109,91,255,.6)' }} />
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 40, background: 'linear-gradient(135deg,#E2E1EC,#B4B3C6)', transform: 'translateZ(-11px)' }} />

            <div style={{ position: 'absolute', inset: 0, borderRadius: 40, boxSizing: 'border-box', padding: 30, transformStyle: 'preserve-3d', background: 'linear-gradient(145deg,rgba(255,255,255,.92),rgba(226,226,236,.82))', border: '1.5px solid rgba(255,255,255,.95)', boxShadow: 'inset 0 2px 10px rgba(255,255,255,.9), inset 0 -4px 14px rgba(120,115,160,.25)', display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div style={{ display: 'flex', gap: 12, transform: 'translateZ(8px)' }}>
                <button onClick={() => setTab(0)} style={tabStyle(tab === 0)}>Upload</button>
                <button onClick={() => setTab(1)} style={tabStyle(tab === 1)}>Insights</button>
              </div>

              <div style={{ position: 'relative', alignSelf: 'flex-end', transform: 'translateZ(14px)' }}>
                <button
                  onClick={() => { setMi((mi + 1) % M.length); setFlip(!flip); }}
                  aria-label="Next marker"
                  style={{ position: 'absolute', left: -22, top: -14, width: 42, height: 42, borderRadius: '50%', border: '1px solid rgba(255,255,255,.9)', background: 'linear-gradient(145deg,#FFFFFF,#DCDBE6)', cursor: 'pointer', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 12px rgba(40,30,100,.25)' }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" /></svg>
                </button>
                <div style={flipCase(12, 6, 20, '0 10px 18px rgba(40,30,100,.35), inset 0 1px 0 rgba(255,255,255,.25)')}>
                  {[0, 1, 2].map((i) => (
                    <div key={i} style={flipTile(56, 72, 10, 38, `${flipAnim} .45s ${i * 0.08}s ease-out both`)}>{m.code[i]}</div>
                  ))}
                </div>
              </div>

              <div style={subCard}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4862' }}>Your Value</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#3FA9F5', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 6px rgba(30,80,150,.35)' }}>
                    <DropIcon size={18} width={2.2} />
                  </div>
                  <span style={{ fontSize: 42, fontWeight: 300, letterSpacing: '-0.02em', color: INK, lineHeight: 1 }}>{m.value}</span>
                  <span style={{ fontSize: 14, fontWeight: 500, color: '#4A4862', alignSelf: 'flex-end', paddingBottom: 6 }}>{m.unit}</span>
                </div>
              </div>

              <div style={{ ...subCard, alignSelf: 'flex-end' }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4862' }}>Reference Range</span>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ fontSize: 28, fontWeight: 300, letterSpacing: '-0.02em', color: INK, lineHeight: 1 }}>{m.range}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, padding: '6px 12px', borderRadius: 999, background: chipBg, color: chipFg }}>{m.status}</span>
                </div>
              </div>

              <div style={{ position: 'relative', boxSizing: 'border-box', width: 380, height: 72, borderRadius: 999, background: 'linear-gradient(90deg,#F59E0B 0%,#7C4DFF 40%,#3B6CFF 100%)', boxShadow: '0 14px 24px rgba(80,60,200,.4), inset 0 2px 4px rgba(255,255,255,.5)', transform: 'translateZ(12px)', marginTop: 'auto' }}>
                <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', paddingLeft: 56, fontSize: 16, fontWeight: 700, color: '#FFFFFF', textShadow: '0 1px 3px rgba(20,10,80,.45)' }}>{barText}</span>
                <button
                  onClick={() => setAnalyzed(!analyzed)}
                  aria-label="Analyze report"
                  style={{ position: 'absolute', top: 8, left: analyzed ? 'calc(100% - 64px)' : '8px', width: 56, height: 56, borderRadius: '50%', border: 0, cursor: 'pointer', background: 'linear-gradient(145deg,#FFFFFF,#E4E0D8)', boxShadow: '0 6px 12px rgba(40,20,100,.35)', transition: 'left .7s cubic-bezier(.3,.9,.3,1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" /></svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <section id="how" style={{ ...section, padding: '40px 48px 56px', display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 640 }}>
          <span style={eyebrow}>How it works</span>
          <h2 style={h2Style}>From a lab PDF to a clear picture in three steps.</h2>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          {STEPS.map(([n, title, text]) => (
            <div key={n} style={{ flex: '1 1 300px', ...glass(32, 28, '0 18px 40px rgba(60,50,120,.12), inset 0 2px 8px rgba(255,255,255,.9)'), display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ alignSelf: 'flex-start', ...flipCase(8, 5, 14, '0 8px 14px rgba(40,30,100,.3)') }}>
                <span style={flipTile(34, 46, 7, 26)}>0</span>
                <span style={flipTile(34, 46, 7, 26)}>{n}</span>
              </div>
              <h3 style={h3Style}>{title}</h3>
              <p style={body15}>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="markers" style={{ ...section, padding: '24px 48px 56px', display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 680 }}>
          <span style={eyebrow}>Markers</span>
          <h2 style={h2Style}>Every marker on your report, explained simply.</h2>
          <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: '#46445F' }}>30 common markers across 7 categories, each with its own range bar and a plain-language explanation.</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
          {CATEGORIES.map(([name, count, chips]) => (
            <div key={name} style={{ flex: '1 1 250px', ...glass(28, 22, '0 12px 28px rgba(60,50,120,.1), inset 0 1px 0 #FFFFFF', '.88', '.72'), display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 18, fontWeight: 600 }}>{name}</span>
                <span style={{ fontSize: 13, color: '#55536B' }}>{count}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {chips.map((c) => (
                  <span key={c} style={{ fontSize: 12, fontWeight: 500, padding: '5px 10px', borderRadius: 999, background: '#FFFFFF', color: '#34324A' }}>{c}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ ...section, padding: '24px 48px 56px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 40 }}>
        <div style={{ flex: '1 1 380px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <span style={eyebrow}>Dashboard</span>
          <h2 style={h2Style}>See where each marker sits, and which ones need attention.</h2>
          <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: '#46445F', maxWidth: 480 }}>Every marker gets a range bar, a status and a short AI note, and the ones that need attention are listed first.</p>
          <Link href="/dashboard" style={{ ...darkPill, alignSelf: 'flex-start' }}>Open the sample dashboard</Link>
        </div>
        <div style={{ flex: '1 1 480px', minWidth: 0, ...glass(32, 24, '0 24px 50px rgba(60,50,120,.18), inset 0 2px 8px rgba(255,255,255,.9)', '.92', '.8'), display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ ...teaserGrid, padding: '0 12px 6px', fontSize: 12, fontWeight: 600, color: '#55536B', textTransform: 'uppercase', letterSpacing: '.06em' }}>
            <span>Marker</span><span>Value</span><span>Range</span><span>Status</span>
          </div>
          {TEASER.map(([name, value, bandLeft, bandW, dotLeft, status]) => {
            const isLow = status === 'Low';
            return (
              <div key={name} style={{ ...teaserGrid, alignItems: 'center', padding: 12, borderRadius: 16, background: 'rgba(255,255,255,.7)' }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{name}</span>
                <span style={{ fontSize: 16, fontWeight: 600 }}>{value}</span>
                <span style={{ position: 'relative', display: 'block', height: 8, borderRadius: 99, background: '#D9D8E6' }}>
                  <span style={{ position: 'absolute', top: 0, left: bandLeft, width: bandW, height: 8, borderRadius: 99, background: '#B7E3C9' }} />
                  <span style={{ position: 'absolute', top: -3, left: dotLeft, width: 14, height: 14, marginLeft: -7, borderRadius: '50%', border: '2px solid #FFFFFF', boxSizing: 'border-box', background: isLow ? '#E58A00' : '#2E9E6B', boxShadow: '0 2px 4px rgba(30,20,80,.3)' }} />
                </span>
                <span style={{ justifySelf: 'start', fontSize: 12, fontWeight: 700, padding: '5px 11px', borderRadius: 999, background: isLow ? '#FCE3BD' : '#D6F1E1', color: isLow ? '#7A3300' : '#14532D' }}>{status}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section id="privacy" style={{ ...section, padding: '24px 48px 56px' }}>
        <div style={{ ...glass(36, 36, '0 18px 40px rgba(60,50,120,.12), inset 0 2px 8px rgba(255,255,255,.9)', '.9', '.78'), display: 'flex', flexWrap: 'wrap', gap: 32 }}>
          <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={h3Style}>Your report stays yours</h3>
            <p style={body15}>You choose what to upload and you can delete a report at any time. [ADD YOUR DATA POLICY]</p>
          </div>
          <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={h3Style}>Information, not diagnosis</h3>
            <p style={body15}>Hemolens explains your numbers in plain language. It does not replace a doctor. Please discuss your results with one.</p>
          </div>
          <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={h3Style}>Made for Indian lab reports</h3>
            <p style={body15}>Units such as mg/dL, U/L and lakh per microlitre, and the layouts used by common Indian labs, are handled.</p>
          </div>
        </div>
      </section>

      <section style={{ ...section, padding: '0 48px 56px' }}>
        <div style={{ position: 'relative', overflow: 'hidden', boxSizing: 'border-box', padding: '56px 40px', borderRadius: 40, background: 'linear-gradient(135deg,#15132B 0%,#2B2370 60%,#4A3AB5 100%)', boxShadow: '0 24px 50px rgba(40,30,110,.35)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 640 }}>
            <h2 style={{ margin: 0, fontSize: 40, lineHeight: 1.1, fontWeight: 600, letterSpacing: '-0.03em', color: '#FFFFFF' }}>Ready to understand your next report?</h2>
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: '#D8D5F5' }}>Upload it and see every marker in under a minute.</p>
          </div>
          <Link href="/upload" style={{ textDecoration: 'none', background: '#FFFFFF', color: INK, fontWeight: 600, fontSize: 16, padding: '16px 30px', borderRadius: 999, boxShadow: '0 10px 24px rgba(0,0,0,.25)' }}>Upload report</Link>
        </div>
      </section>

      <footer style={{ ...section, padding: '0 48px 40px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, fontSize: 14, color: '#46445F' }}>
        <span style={{ fontWeight: 600, color: INK }}>Hemolens</span>
        <span>For information only. Not a medical diagnosis.</span>
        <span style={{ display: 'flex', gap: 20 }}>
          <Link href="/dashboard" style={{ textDecoration: 'none', color: '#46445F' }}>Dashboard</Link>
          <Link href="/upload" style={{ textDecoration: 'none', color: '#46445F' }}>Upload</Link>
        </span>
      </footer>
    </Page>
  );
}
