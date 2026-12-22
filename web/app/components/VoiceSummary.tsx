'use client';
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { gsap, useGSAP } from '../landing/gsap';
import type { StoredReport } from '../lib/report/store';
import { buildSummary } from '../lib/report/summary';
import { useProfile } from '../lib/report/profile';
import { BY_CODE } from '../lib/report/parse';
import { createSpeechQueue } from '../lib/voice/speech-queue';
import { brief, converse, isEcho, isStop, STARTERS } from '../lib/voice/converse';
import { createEars, type Recognizer } from '../lib/voice/ears';

type Props = { report: StoredReport; reports: StoredReport[]; onSelect: (code: string) => void };
type Message = { id: number; from: 'you' | 'bot'; text: string; chips?: string[]; ai?: boolean };

const getRec = (): (new () => Recognizer) | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const RATES = [0.85, 1, 1.15, 1.3];
const lastWord = (t: string) => t.trim().split(/\s+/).at(-1) ?? '';

// macOS novelty voices sing or warble; network voices can stutter. Never offer them.
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley)\b/i;

export default function VoiceSummary({ report, reports, onSelect }: Props) {
  const root = useRef<HTMLElement>(null);
  const [profile, setProfile] = useProfile();
  const summary = useMemo(() => buildSummary(report, reports, profile), [report, reports, profile]);
  const opening = useMemo(() => brief(report), [report]);

  const [messages, setMessages] = useState<Message[]>([]);
  const [q, setQ] = useState('');
  const [hearing, setHearing] = useState(''); // words heard so far
  const [talking, setTalking] = useState(false); // microphone conversation is on
  const [playing, setPlaying] = useState(false); // assistant is speaking
  const [thinking, setThinking] = useState(false);
  const [note, setNote] = useState('');
  const [idx, setIdx] = useState(-1); // full summary sentence being read
  const [showFull, setShowFull] = useState(false);
  const [rate, setRate] = useState(1);
  const [canSpeak, setCanSpeak] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState('');
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiQuestions, setAiQuestions] = useState(false);
  const aiRequest = useRef<AbortController | null>(null);
  const answerRequest = useRef<AbortController | null>(null);
  const visibleSentences = aiSummary ? [aiSummary] : summary.sentences;

  const nextId = useRef(1);
  const lastCode = useRef<string | null>(null);
  const token = useRef(0); // invalidates old utterance callbacks
  const live = useRef<SpeechSynthesisUtterance | null>(null);
  const speech = useRef<{ text: string; on: boolean; ended: number }>({ text: '', on: false, ended: 0 });
  const speechQueue = useRef<ReturnType<typeof createSpeechQueue<SpeechSynthesisUtterance>> | null>(null);
  const ears = useRef<ReturnType<typeof createEars> | null>(null);
  const bars = useRef<gsap.core.Timeline | null>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCanSpeak('speechSynthesis' in window);
    setCanListen(!!getRec());
    return () => { quiet(); ears.current?.stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Clean local English voices, best quality first. Voices load late in Chrome, so listen for changes.
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const ss = window.speechSynthesis;
    const rank = (v: SpeechSynthesisVoice) => (/premium/i.test(v.name) ? 0 : /enhanced/i.test(v.name) ? 1 : /^(Samantha|Daniel|Karen|Moira|Rishi|Tessa|Ava|Allison|Susan|Serena|Microsoft)/i.test(v.name) ? 2 : 3);
    const load = () => {
      const list = ss.getVoices().filter((v) => v.lang.startsWith("en") && v.localService && !NOVELTY.test(v.name)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
      setVoices(list);
      let saved = ""; try { saved = localStorage.getItem("hemolens.voice") ?? ""; } catch { /* optional */ }
      const best = list.find((v) => /premium|enhanced/i.test(v.name) && v.lang === navigator.language) ?? list.find((v) => v.lang === navigator.language) ?? list.find((v) => v.name === "Samantha") ?? list[0];
      setVoiceName(list.some((v) => v.name === saved) ? saved : best?.name ?? "");
    };
    load();
    ss.addEventListener("voiceschanged", load);
    return () => ss.removeEventListener("voiceschanged", load);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function chooseVoice(name: string) {
    setVoiceName(name);
    try { localStorage.setItem("hemolens.voice", name); } catch { /* optional */ }
  }

  // a different report starts a fresh conversation
  useEffect(() => {
    quiet(); ears.current?.stop();
    setMessages([]); setNote(''); setAiSummary(null); setAiError(''); setAiBusy(false); setAiQuestions(false); setShowFull(false);
    lastCode.current = null;
    return () => { aiRequest.current?.abort(); answerRequest.current?.abort(); };
  }, [report.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Speak as one utterance: chaining sentences repeated words when Chrome fired "end" twice. */
  function speak(parts: string[], first = -1, speed = rate) {
    if (!canSpeak || !parts.length) return;
    const my = ++token.current;
    const text = parts.join(' ');
    const starts: number[] = []; let acc = 0;
    for (const p of parts) { starts.push(acc); acc += p.length + 1; }
    const u = new SpeechSynthesisUtterance(text);
    const chosen = voices.find((v) => v.name === voiceName) ?? voices[0];
    if (chosen) u.voice = chosen;
    u.rate = speed;
    u.onboundary = (e) => {
      if (token.current !== my) return;
      ears.current?.touch();
      if (first < 0) return;
      let k = 0; while (k + 1 < starts.length && starts[k + 1] <= e.charIndex) k++;
      setIdx(first + k);
    };
    u.onend = u.onerror = () => {
      if (token.current !== my) return;
      token.current++;
      speech.current = { text, on: false, ended: Date.now() };
      setPlaying(false); setIdx(-1); ears.current?.touch();
    };
    live.current = u; // keep a reference so Chrome does not drop its events
    speech.current = { text, on: true, ended: 0 };
    setPlaying(true); setIdx(first);
    ears.current?.forget();
    if (!speechQueue.current) speechQueue.current = createSpeechQueue({ cancel: () => window.speechSynthesis.cancel(), speak: (x) => window.speechSynthesis.speak(x) }, 80);
    speechQueue.current.speak(u);
  }

  /** Stop talking and drop any answer still on its way. The microphone is left as it is. */
  function quiet() {
    token.current++;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.resume(); } catch { /* not paused */ }
      if (speechQueue.current) speechQueue.current.stop(); else window.speechSynthesis.cancel();
    }
    if (speech.current.on) speech.current = { ...speech.current, on: false, ended: Date.now() };
    answerRequest.current?.abort(); answerRequest.current = null;
    setPlaying(false); setIdx(-1); setThinking(false);
  }

  const add = (m: Omit<Message, 'id'>) => setMessages((all) => [...all.slice(-30), { ...m, id: nextId.current++ }]);
  function readFull(from = 0) { setShowFull(true); speak(visibleSentences.slice(from), from); }

  function reportForAi() {
    const results = report.results.filter(r => r.sure && Number.isFinite(r.value) && Object.hasOwn(BY_CODE, r.code) && r.unit === BY_CODE[r.code].canonical_unit).map(r => ({ code: r.code, value: r.value, low: r.rangeSource === 'report' ? r.low : null, high: r.rangeSource === 'report' ? r.high : null }));
    const models = (report.analysis?.output.results ?? []).filter(m => ['sugar', 'iron', 'cholesterol', 'kidney'].includes(m.model) && ['research_prediction', 'skipped', 'insufficient_data'].includes(m.status) && (m.status !== 'research_prediction' || (typeof m.probability === 'number' && Number.isFinite(m.probability) && m.probability >= 0 && m.probability <= 1))).map(m => ({ model: m.model, status: m.status, ...(m.status === 'research_prediction' ? { probability: m.probability } : {}) }));
    return { results, models };
  }

  /** `aloud` is true for spoken questions: a typed question gets a silent answer. */
  async function ask(raw: string, aloud = false) {
    const text = raw.trim();
    if (!text) return;
    quiet(); setNote(''); setQ('');
    const r = converse(text, { report, reports, summary, last: lastCode.current });
    if (r.action === 'stop') return;
    add({ from: 'you', text });
    if (r.action === 'repeat') { speak([[...messages].reverse().find((m) => m.from === 'bot')?.text ?? opening]); return; }
    if (r.action === 'full') { add({ from: 'bot', text: 'Reading the full summary. Say or press “stop” any time.' }); readFull(); return; }
    let speed = rate;
    if (r.action === 'slower' || r.action === 'faster') {
      const at = RATES.indexOf(rate) + (r.action === 'faster' ? 1 : -1);
      speed = RATES[Math.max(0, Math.min(RATES.length - 1, at))]; setRate(speed);
    }
    if (r.unknown && aiQuestions) { await askAi(text, aloud); return; }
    if (r.code) { lastCode.current = r.code; onSelect(r.code); }
    add({ from: 'bot', text: r.text, chips: r.chips });
    if (aloud) speak([r.text], -1, speed);
    if (r.action === 'end') ears.current?.stop();
  }

  async function askAi(text: string, aloud: boolean) {
    const data = reportForAi();
    if (!data.results.length) { add({ from: 'bot', text: 'There are no confirmed values on this report to ask about.' }); return; }
    const controller = new AbortController(); answerRequest.current = controller; setThinking(true);
    try {
      const response = await fetch('/api/report-summary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, question: text.slice(0, 500) }), signal: controller.signal, cache: 'no-store' });
      const body = await response.json();
      if (!response.ok || typeof body.summary !== 'string' || !body.summary.trim()) throw new Error(body.message || '');
      if (controller.signal.aborted) return;
      add({ from: 'bot', text: body.summary, ai: true });
      if (aloud) speak([body.summary]);
    } catch (error) {
      if (!controller.signal.aborted) add({ from: 'bot', text: (error instanceof Error && error.message) || 'The AI answer did not arrive. Please try again.' });
    } finally { if (answerRequest.current === controller) { answerRequest.current = null; setThinking(false); } }
  }

  async function generateAiSummary() {
    const reportData = reportForAi();
    if (!reportData.results.length) { setAiError('No confirmed, supported report values are available to summarize.'); return; }
    quiet(); setAiBusy(true); setAiError('');
    const controller = new AbortController(); aiRequest.current = controller;
    try {
      const response = await fetch('/api/report-summary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(reportData), signal: controller.signal, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'AI summary is unavailable. Please try again.');
      if (typeof data.summary !== 'string' || !data.summary.trim()) throw new Error('AI summary is unavailable. Please try again.');
      setAiSummary(data.summary);
    } catch (error) { if (!controller.signal.aborted) setAiError(error instanceof Error ? error.message : 'AI summary is unavailable. Please try again.'); }
    finally { if (aiRequest.current === controller) { aiRequest.current = null; setAiBusy(false); } }
  }

  // ── microphone ──
  function heardSoFar(text: string) {
    if (speech.current.on) {
      // Its own voice is in the recording too, so look only at the newest word.
      const word = lastWord(text);
      if (isStop(text) || (isStop(word) && !isEcho(word, speech.current.text))) { quiet(); ears.current?.forget(); setHearing(''); }
      return;
    }
    setHearing(text);
  }
  function heard(text: string) {
    setHearing('');
    const s = speech.current;
    if (s.on) {
      if (isStop(text)) { quiet(); return; }
      if (isEcho(text, s.text)) return;
      void ask(text, true); // talking over it is a new question
      return;
    }
    const justSpoke = Date.now() - s.ended < 1500;
    if (justSpoke && ((text.split(/\s+/).length >= 3 && isEcho(text, s.text)) || isStop(lastWord(text)))) return;
    void ask(text, true);
  }
  // The recogniser outlives renders, so it always calls the newest handlers.
  const handlers = useRef({ heard, heardSoFar });
  handlers.current = { heard, heardSoFar };

  function startTalking() {
    const R = getRec();
    if (!R) return;
    quiet(); setNote(''); setHearing('');
    ears.current?.stop();
    ears.current = createEars(R, {
      onReady: () => setTalking(true),
      onInterim: (t) => handlers.current.heardSoFar(t),
      onFinal: (t) => handlers.current.heard(t),
      onOff: (why) => {
        setTalking(false); setHearing('');
        setNote(why === 'blocked' ? 'The microphone is blocked. Allow it from the icon in the address bar, then tap Talk again.'
          : why === 'no-mic' ? 'No microphone found. You can type instead.'
          : why === 'network' ? 'The speech service could not be reached. You can type instead.'
          : why === 'failed' ? 'The microphone would not start. You can type instead.'
          : why === 'idle' ? 'Microphone off after a quiet moment. Tap Talk to continue.' : '');
      },
    }, { lang: navigator.language || 'en-US' });
    ears.current.start();
  }
  function orb() {
    if (playing || thinking) { quiet(); return; }
    if (talking) { ears.current?.stop(); return; }
    if (canListen) startTalking(); else speak([opening]);
  }

  // Esc stops everything; so does leaving the tab.
  useEffect(() => {
    const all = () => { quiet(); ears.current?.stop(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') all(); };
    const onHide = () => { if (document.hidden) all(); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHide); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // newest message in view, without moving the page
  useEffect(() => { const el = log.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }, [messages, thinking, hearing]);
  // keep the sentence being read in view
  useEffect(() => {
    const el = root.current?.querySelector<HTMLElement>(`[data-i="${idx}"]`);
    const box = root.current?.querySelector<HTMLElement>('.vs-transcript');
    if (el && box) gsap.to(box, { scrollTop: el.offsetTop - box.offsetTop - 40, duration: 0.6, ease: 'power2.out' });
  }, [idx]);

  const mode = thinking ? 'thinking' : playing ? 'speaking' : talking ? 'listening' : 'idle';
  // bars move only when something is happening
  useGSAP(() => {
    bars.current?.kill();
    const els = gsap.utils.toArray<HTMLElement>('.vs-bar');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || mode === 'idle') { gsap.to(els, { scaleY: 0.35, duration: 0.3 }); return; }
    const tl = gsap.timeline({ repeat: -1 });
    const high = mode === 'speaking' ? 0.95 : 0.4;
    els.forEach((b, i) => tl.to(b, { scaleY: () => 0.25 + Math.random() * high, duration: mode === 'speaking' ? 0.18 : 0.4, ease: 'sine.inOut', repeat: 7, yoyo: true, repeatRefresh: true }, i * 0.04));
    bars.current = tl;
    return () => { tl.kill(); };
  }, { scope: root, dependencies: [mode] });

  const label = { idle: canListen ? 'Talk' : 'Listen', listening: 'Listening', speaking: 'Speaking', thinking: 'Thinking' }[mode];
  const hint = {
    idle: canListen ? 'Tap once, then just talk. It keeps listening between questions.' : 'Your browser cannot listen, so type your question.',
    listening: 'Go ahead. Tap to turn the microphone off.',
    speaking: talking ? 'Say “stop”, ask something else, or tap.' : 'Tap to stop.',
    thinking: 'Tap to cancel.',
  }[mode];
  const chips = messages.length ? [...messages].reverse().find((m) => m.from === 'bot')?.chips : STARTERS;
  const submit = (e: FormEvent) => { e.preventDefault(); void ask(q); };

  return (
    <section ref={root} className="vs" aria-labelledby="vs-title">
      <div className="vs-left">
        <h2 id="vs-title">Ask about your report</h2>
        <button type="button" className={`vs-orb is-${mode}`} onClick={orb} disabled={!canListen && !canSpeak}
          aria-label={{ idle: canListen ? 'Start talking' : 'Hear the short summary', listening: 'Turn the microphone off', speaking: 'Stop speaking', thinking: 'Cancel the question' }[mode]}>
          <span className="vs-bars" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} className="vs-bar" />)}</span>
          <b>{label}</b>
        </button>
        <p className="vs-hint" role="status">{note || hint}</p>
        {talking && mode !== 'listening' && <button type="button" className="lx-pill" onClick={() => { quiet(); ears.current?.stop(); }}>End conversation</button>}
      </div>

      <div className="vs-right">
        <div className="vs-log" ref={log} role="log" aria-label="Conversation" tabIndex={0}>
          <div className="vs-msg is-bot"><p>{opening}</p></div>
          {messages.map((m) => (
            <div key={m.id} className={`vs-msg is-${m.from}`}>
              <p>{m.text}</p>
              {m.from === 'bot' && canSpeak && !talking && <button type="button" className="vs-say" onClick={() => speak([m.text])} aria-label="Read this answer aloud"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Zm12.5-.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
              {m.ai && <small>AI answer. Check it against your report.</small>}
            </div>
          ))}
          {hearing && <div className="vs-msg is-you is-live"><p>{hearing}…</p></div>}
          {thinking && <div className="vs-msg is-bot is-live"><p>Thinking…</p></div>}
        </div>

        {!!chips?.length && !thinking && <div className="vs-chips">{chips.map((c) => <button key={c} type="button" onClick={() => void ask(c, talking)}>{c}</button>)}</div>}

        <form className="vs-ask" onSubmit={submit}>
          <input className="lx-input" value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} placeholder="Type a question" aria-label="Type a question about your report" />
          <button type="submit" className="lx-btn lx-btn-primary" disabled={!q.trim()}>Ask</button>
        </form>

        <div className="vs-extras">
          <details open={showFull} onToggle={(e) => setShowFull(e.currentTarget.open)}>
            <summary>Full summary</summary>
            <div className="vs-transcript">
              {visibleSentences.map((t, i) => <Fragment key={i}><button type="button" data-i={i} className={`vs-s${i === idx ? ' is-now' : ''}`} onClick={() => readFull(i)}>{t}</button>{' '}</Fragment>)}
            </div>
            {canSpeak && <button type="button" className="lx-pill" onClick={() => (playing ? quiet() : readFull())}>{playing ? 'Stop reading' : 'Read aloud'}</button>}
            {summary.watch.length > 0 && <div className="vs-watch"><b>Worth watching</b><div>{summary.watch.map((w) => <button key={w.code} type="button" className={`vs-w ${w.level}`} onClick={() => onSelect(w.code)}><i />{w.name}<small>{w.why}</small></button>)}</div></div>}
            {summary.recheck.length > 0 && <p className="vs-recheck"><b>Ask about rechecking</b> {summary.recheck.join(' · ')}</p>}
            <div className="vs-ai-summary">
              <button type="button" className="lx-pill" disabled={aiBusy} onClick={() => void generateAiSummary()}>{aiBusy ? 'Writing…' : aiSummary ? 'Write again with OpenAI' : 'Write it with OpenAI instead'}</button>
              {aiSummary && <button type="button" className="lx-linkbtn" onClick={() => { quiet(); setAiSummary(null); }}>Use the local summary</button>}
              <p>This sends confirmed values, printed ranges and saved research scores to OpenAI, not your name, file, date or profile. OpenAI may keep data under its API policy. AI text is not a diagnosis.</p>
              {aiError && <p className="lx-err" role="alert">{aiError}</p>}
            </div>
          </details>

          <details>
            <summary>Voice and settings</summary>
            <div className="vs-settings">
              {canSpeak && voices.length > 0 && (
                <div className="vs-voice">
                  <label>Voice
                    <select className="lx-input" value={voiceName} onChange={(e) => chooseVoice(e.target.value)}>
                      {voices.map((v) => <option key={v.name} value={v.name}>{v.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()}{/premium|enhanced/i.test(v.name) ? ' ★' : ''} · {v.lang}</option>)}
                    </select>
                  </label>
                  <label>Speed
                    <select className="lx-input" value={rate} onChange={(e) => setRate(Number(e.target.value))}>{RATES.map((r) => <option key={r} value={r}>{r}×</option>)}</select>
                  </label>
                  <button type="button" className="lx-pill" onClick={() => speak(['Hi. This is how I sound.'])}>Test</button>
                </div>
              )}
              {canSpeak && voices.length > 0 && !voices.some((v) => /premium|enhanced/i.test(v.name)) && <p className="vs-note">For a clearer voice on Mac: System Settings, Accessibility, Spoken Content, System voice, Manage Voices. Download an English voice marked Enhanced or Premium, then reload.</p>}
              <div className="vs-profile" role="group" aria-label="Your profile">
                <label>Age <input className="lx-input" inputMode="numeric" value={profile.age ?? ''} placeholder="Optional"
                  onChange={(e) => { const n = Number(e.target.value); setProfile({ ...profile, age: e.target.value && Number.isInteger(n) && n > 0 && n <= 120 ? n : undefined }); }} /></label>
                <label>Sex <select className="lx-input" value={profile.sex ?? ''} onChange={(e) => setProfile({ ...profile, sex: (e.target.value || undefined) as 'female' | 'male' | undefined })}>
                  <option value="">Optional</option><option value="female">Female</option><option value="male">Male</option>
                </select></label>
              </div>
              <label className="vs-ai-consent"><input type="checkbox" checked={aiQuestions} onChange={(e) => { setAiQuestions(e.target.checked); if (!e.target.checked) { answerRequest.current?.abort(); setThinking(false); } }} />
                <span>Use OpenAI for questions this page cannot answer. Those questions, your confirmed values, printed ranges and saved research scores are sent to OpenAI. Leave out names and private details.</span></label>
            </div>
          </details>
        </div>
        <p className="vs-note">Answers come from your saved report. Not a diagnosis.{canListen ? ' While the microphone is on, your browser may send audio to its speech provider (Google, in Chrome).' : ''}</p>
      </div>
    </section>
  );
}
