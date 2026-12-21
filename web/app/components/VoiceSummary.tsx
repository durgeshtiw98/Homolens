'use client';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { gsap, useGSAP } from '../landing/gsap';
import type { StoredReport } from '../lib/report/store';
import { answer, buildSummary } from '../lib/report/summary';
import { useProfile } from '../lib/report/profile';
import { BY_CODE } from '../lib/report/parse';
import { createSpeechQueue } from '../lib/voice/speech-queue';

type Props = { report: StoredReport; reports: StoredReport[]; onSelect: (code: string) => void };

type Rec = { lang: string; interimResults: boolean; maxAlternatives: number; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: ((e: unknown) => void) | null };
const getRec = (): (new () => Rec) | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

// macOS novelty voices sing or warble; network voices can stutter. Never offer them.
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley)\b/i;

export default function VoiceSummary({ report, reports, onSelect }: Props) {
  const root = useRef<HTMLElement>(null);
  const [profile, setProfile] = useProfile();
  const summary = useMemo(() => buildSummary(report, reports, profile), [report, reports, profile]);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const aiRequest = useRef<AbortController | null>(null);
  const [aiQuestions, setAiQuestions] = useState(false);
  const [answerBusy, setAnswerBusy] = useState(false);
  const answerRequest = useRef<AbortController | null>(null);
  const visibleSentences = aiSummary ? [aiSummary] : summary.sentences;
  const [idx, setIdx] = useState(-1); // sentence being spoken
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [canSpeak, setCanSpeak] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const [listening, setListening] = useState(false);
  const [q, setQ] = useState('');
  const [reply, setReply] = useState<{ q: string; a: string } | null>(null);
  const token = useRef(0); // invalidates old utterance callbacks
  const bars = useRef<gsap.core.Timeline | null>(null);
  const live = useRef<SpeechSynthesisUtterance | null>(null);
  const recRef = useRef<Rec | null>(null);
  const recToken = useRef(0);
  const recTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listeningRef = useRef(false);
  const speechQueue = useRef<ReturnType<typeof createSpeechQueue<SpeechSynthesisUtterance>> | null>(null);
  const [micMsg, setMicMsg] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState("");

  useEffect(() => {
    setCanSpeak(typeof window !== 'undefined' && 'speechSynthesis' in window);
    setCanListen(!!getRec());
    return () => { token.current++; speechQueue.current?.stop(); stopRecognition(false); };
  }, []);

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

  // stop when the report changes
  useEffect(() => { stop(); stopRecognition(); setReply(null); setAiSummary(null); setAiError(''); setAiBusy(false); setAiQuestions(false); setAnswerBusy(false); aiRequest.current?.abort(); answerRequest.current?.abort(); return () => { aiRequest.current?.abort(); answerRequest.current?.abort(); }; }, [report.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Local, natural voices only: network voices and macOS novelty voices stutter or repeat words.
  function voice() {
    return voices.find((v) => v.name === voiceName) ?? voices[0] ?? null;
  }

  // Cancel both queued and active speech before starting the next utterance.
  function queue(u: SpeechSynthesisUtterance, my: number) {
    stopRecognition();
    if (token.current !== my) return;
    if (!speechQueue.current) speechQueue.current = createSpeechQueue({ cancel: () => window.speechSynthesis.cancel(), speak: utterance => window.speechSynthesis.speak(utterance) });
    speechQueue.current.speak(u);
  }

  // One utterance for the rest of the summary. Chaining per sentence repeated words when Chrome fired "end" twice.
  function speakFrom(i: number) {
    if (!canSpeak) return;
    const my = ++token.current;
    if (i >= visibleSentences.length) { setPlaying(false); setIdx(-1); return; }
    const parts = visibleSentences.slice(i);
    const starts: number[] = []; let acc = 0;
    for (const p of parts) { starts.push(acc); acc += p.length + 1; }
    const u = new SpeechSynthesisUtterance(parts.join(" "));
    const vv = voice(); if (vv) u.voice = vv;
    u.rate = rate;
    let finished = false;
    const finish = () => { if (finished || token.current !== my) return; finished = true; setPlaying(false); setIdx(-1); };
    u.onboundary = (e) => {
      if (token.current !== my) return;
      let k = 0; while (k + 1 < starts.length && starts[k + 1] <= e.charIndex) k++;
      setIdx(i + k);
    };
    u.onend = finish;
    u.onerror = finish;
    live.current = u; // keep a reference so Chrome does not drop its events
    setIdx(i); setPlaying(true);
    queue(u, my);
  }

  function play(from = idx < 0 ? 0 : idx) {
    speakFrom(from);
  }

  function hardStop() {
    token.current++;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const ss = window.speechSynthesis;
    try { ss.resume(); } catch { /* not paused */ }
    if (speechQueue.current) speechQueue.current.stop(); else ss.cancel();
    setPlaying(false);
  }
  function stop() { hardStop(); setIdx(-1); answerRequest.current?.abort(); answerRequest.current = null; setAnswerBusy(false); }
  // Trust the speaker, not only React state, when deciding whether the button should stop.
  const isSpeaking = () => playing || (typeof window !== 'undefined' && 'speechSynthesis' in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending));

  function say(text: string) {
    if (!canSpeak) return;
    const my = ++token.current;
    const u = new SpeechSynthesisUtterance(text);
    const vv = voice(); if (vv) u.voice = vv;
    u.rate = rate;
    setPlaying(true); setIdx(-1);
    let finished = false;
    u.onend = u.onerror = () => { if (finished || token.current !== my) return; finished = true; setPlaying(false); };
    live.current = u;
    queue(u, my);
  }

  function reportForAi() {
    const results = report.results.filter(r => r.sure && Number.isFinite(r.value) && Object.hasOwn(BY_CODE, r.code) && r.unit === BY_CODE[r.code].canonical_unit).map(r => ({ code: r.code, value: r.value, low: r.rangeSource === 'report' ? r.low : null, high: r.rangeSource === 'report' ? r.high : null }));
    const models = (report.analysis?.output.results ?? []).filter(m => ['sugar', 'iron', 'cholesterol', 'kidney'].includes(m.model) && ['research_prediction', 'skipped', 'insufficient_data'].includes(m.status) && (m.status !== 'research_prediction' || (typeof m.probability === 'number' && Number.isFinite(m.probability) && m.probability >= 0 && m.probability <= 1))).map(m => ({ model: m.model, status: m.status, ...(m.status === 'research_prediction' ? { probability: m.probability } : {}) }));
    return { results, models };
  }

  async function ask(text: string) {
    const t = text.trim();
    if (!t) return;
    const lower = t.toLowerCase();
    // voice commands
    if (/^(stop|pause|quiet|be quiet|shut up|enough|cancel|silence)\b/.test(lower)) { stop(); setMicMsg('Stopped.'); return; }
    if (/^(?:(?:read|play|start|repeat)(?: (?:the |my )?summary)?|summari[sz]e(?: (?:the |my )?report)?|tell me about my report)[.!?]*$/.test(lower)) { setReply(null); play(0); return; }
    if (aiQuestions) {
      const reportData = reportForAi();
      if (!reportData.results.length || t.length > 500) { setMicMsg(!reportData.results.length ? 'No confirmed, supported report values are available.' : 'Please keep your question under 500 characters.'); return; }
      stop(); stopRecognition(); answerRequest.current?.abort();
      const controller = new AbortController(); answerRequest.current = controller; setAnswerBusy(true); setMicMsg('Thinking about your question…');
      try {
        const response = await fetch('/api/report-summary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...reportData, question: t }), signal: controller.signal, cache: 'no-store' });
        const data = await response.json();
        if (!response.ok || typeof data.summary !== 'string' || !data.summary.trim()) throw new Error(data.message || 'The AI assistant is unavailable. Please try again.');
        if (!controller.signal.aborted) { setReply({ q: t, a: data.summary }); setMicMsg('Answer ready. Tap the microphone to ask another question.'); say(data.summary); }
      } catch (error) { if (!controller.signal.aborted) setMicMsg(error instanceof Error ? error.message : 'The AI assistant is unavailable. Please try again.'); }
      finally { if (answerRequest.current === controller) { answerRequest.current = null; setAnswerBusy(false); } }
      return;
    }
    const a = answer(t, report, reports, summary);
    setReply({ q: t, a });
    say(a);
    const hit = report.results.find((r) => lower.includes(r.name.toLowerCase()));
    if (hit) onSelect(hit.code);
  }

  async function generateAiSummary() {
    const reportData = reportForAi();
    if (!reportData.results.length) { setAiError('No confirmed, supported report values are available to summarize.'); return; }
    stop(); stopRecognition(); setAiBusy(true); setAiError('');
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

  function stopRecognition(update = true) {
    recToken.current++;
    if (recTimer.current !== null) { clearTimeout(recTimer.current); recTimer.current = null; }
    const rec = recRef.current;
    recRef.current = null;
    if (rec) { rec.onresult = null; rec.onend = null; rec.onerror = null; try { rec.stop(); } catch { /* Already stopped. */ } }
    listeningRef.current = false;
    if (update) setListening(false);
  }

  function listen() {
    const R = getRec();
    if (!R) return;
    if (listeningRef.current) { stopRecognition(); setMicMsg('Listening stopped.'); return; }
    stop(); // never listen while talking: the mic would hear the assistant
    setMicMsg('Starting microphone…');
    listeningRef.current = true;
    setListening(true);
    const session = ++recToken.current;
    recTimer.current = setTimeout(() => {
      recTimer.current = null;
      if (session !== recToken.current) return;
      const rec = new R();
      recRef.current = rec;
      rec.lang = navigator.language || 'en-US'; rec.interimResults = false; rec.maxAlternatives = 1;
      let heard: string | null = null;
      rec.onresult = (e) => {
        if (session !== recToken.current || heard !== null) return;
        const t = e.results[0]?.[0]?.transcript?.trim();
        if (!t) return;
        heard = t;
        setMicMsg('Processing your question…');
        try { rec.stop(); } catch { /* onend still delivers the result when available. */ }
      };
      rec.onerror = (e) => {
        if (session !== recToken.current) return;
        const why = (e as { error?: string }).error;
        setMicMsg(why === 'not-allowed' || why === 'service-not-allowed' ? 'Microphone is blocked. Allow it from the icon in the address bar, then try again.'
          : why === 'no-speech' ? 'I didn’t hear anything. Tap the mic and speak.'
          : why === 'audio-capture' ? 'No microphone found.'
          : why === 'network' ? 'The speech service could not be reached. Type your question instead.'
          : why === 'aborted' ? '' : 'Something went wrong with the microphone. Type your question instead.');
        heard = null; listeningRef.current = false; setListening(false);
      };
      rec.onend = () => {
        if (session !== recToken.current) return;
        recToken.current++;
        recRef.current = null; listeningRef.current = false; setListening(false);
        if (heard) { const question = heard; setMicMsg(`Heard: “${question}”`); setQ(question); void ask(question); }
      };
      try { rec.start(); setMicMsg('Listening… speak now'); } catch { recRef.current = null; listeningRef.current = false; setListening(false); setMicMsg('Could not start the microphone. Type your question instead.'); }
    }, 300);
  }

  // Esc stops speaking; leaving the tab stops too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { stop(); stopRecognition(); } };
    const onHide = () => { if (document.hidden) { stop(); stopRecognition(); } };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHide); stopRecognition(false); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: FormEvent) => { e.preventDefault(); void ask(q); };

  // entrance
  useGSAP(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.from('.vs-orb', { scale: 0.6, autoAlpha: 0, duration: 1, ease: 'back.out(1.8)', scrollTrigger: { trigger: root.current, start: 'top 85%' } });
    gsap.from('.vs-line', { y: 14, autoAlpha: 0, stagger: 0.05, duration: 0.6, ease: 'power3.out', scrollTrigger: { trigger: root.current, start: 'top 85%' } });
  }, { scope: root, dependencies: [report.id] });

  // equaliser bars: breathe when idle, dance while speaking
  useGSAP(() => {
    bars.current?.kill();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = gsap.utils.toArray<HTMLElement>('.vs-bar');
    const tl = gsap.timeline({ repeat: -1 });
    if (playing || listening) {
      els.forEach((b, i) => tl.to(b, { scaleY: () => 0.25 + Math.random() * 0.95, duration: 0.18, ease: 'sine.inOut', repeat: 7, yoyo: true, repeatRefresh: true }, i * 0.03));
      gsap.to('.vs-orb-glow', { scale: 1.25, autoAlpha: 0.9, duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    } else {
      tl.to(els, { scaleY: 0.35, duration: 1.1, stagger: { each: 0.08, yoyo: true, repeat: 1 }, ease: 'sine.inOut' });
      gsap.to('.vs-orb-glow', { scale: 1, autoAlpha: 0.4, duration: 0.6 });
    }
    bars.current = tl;
    return () => { tl.kill(); gsap.killTweensOf('.vs-orb-glow'); };
  }, { scope: root, dependencies: [playing, listening] });

  // keep the spoken sentence in view
  useEffect(() => {
    const el = root.current?.querySelector<HTMLElement>(`[data-i="${idx}"]`);
    const box = root.current?.querySelector<HTMLElement>('.vs-transcript');
    if (el && box) gsap.to(box, { scrollTop: el.offsetTop - box.offsetTop - 40, duration: 0.6, ease: 'power2.out' });
  }, [idx]);

  return (
    <section ref={root} className="vs" aria-labelledby="vs-title">
      <div className="vs-left">
        <span className="lx-eyebrow vs-line">Voice assistant</span>
        <h2 id="vs-title" className="vs-line">Your report,<br /><span className="lx-dim">explained out loud.</span></h2>

        <button type="button" className={`vs-orb${playing ? ' is-on' : ''}`} onClick={() => (isSpeaking() ? stop() : play(0))} disabled={!canSpeak} aria-label={playing ? 'Stop summary' : 'Listen to summary'}>
          <span className="vs-orb-glow" aria-hidden="true" />
          <span className="vs-bars" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} className="vs-bar" />)}</span>
          <b>{playing ? 'Stop' : 'Listen'}</b>
        </button>
        <div className="vs-controls vs-line">
          {playing ? <button type="button" className="lx-pill vs-stop" onClick={stop}>■ Stop</button> : <button type="button" className="lx-pill" onClick={() => play(0)}>From start</button>}
          {[1, 1.25].map((r) => <button key={r} type="button" className="lx-pill" aria-pressed={rate === r} onClick={() => setRate(r)}>{r}×</button>)}
        </div>
        {canSpeak && voices.length > 0 && (
          <div className="vs-voice vs-line">
            <label>Voice
              <select className="lx-input" value={voiceName} onChange={(e) => chooseVoice(e.target.value)}>
                {voices.map((v) => <option key={v.name} value={v.name}>{v.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()}{/premium|enhanced/i.test(v.name) ? ' ★' : ''} · {v.lang}</option>)}
              </select>
            </label>
            <button type="button" className="lx-pill" onClick={() => say('Hi. This is how I will read your report.')}>Test</button>
          </div>
        )}
        {canSpeak && voices.length > 0 && !voices.some((v) => /premium|enhanced/i.test(v.name)) && (
          <p className="vs-note">For a clearer voice on Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices, download an English voice marked Enhanced or Premium, then reload this page.</p>
        )}
        {!canSpeak && <p className="vs-note">Your browser cannot read text aloud. The summary is written out here.</p>}

        <form className="vs-profile vs-line" onSubmit={(e) => e.preventDefault()} aria-label="Your profile">
          <span>Profile <small>optional · saved in this browser</small></span>
          <label>Age <input className="lx-input" inputMode="numeric" value={profile.age ?? ''} placeholder="—"
            onChange={(e) => { const n = Number(e.target.value); setProfile({ ...profile, age: e.target.value && Number.isInteger(n) && n > 0 && n <= 120 ? n : undefined }); }} /></label>
          <label>Sex <select className="lx-input" value={profile.sex ?? ''} onChange={(e) => setProfile({ ...profile, sex: (e.target.value || undefined) as 'female' | 'male' | undefined })}>
            <option value="">—</option><option value="female">Female</option><option value="male">Male</option>
          </select></label>
        </form>
      </div>

      <div className="vs-right">
        <div className="vs-transcript" aria-live="polite">
          {visibleSentences.map((t, i) => (
            <button key={i} type="button" data-i={i} className={`vs-s${i === idx ? ' is-now' : i < idx ? ' is-done' : ''}`} onClick={() => play(i)}>{t} </button>
          ))}
        </div>

        <div className="vs-ai-summary vs-line">
          <p>Optional AI summary: pressing Generate sends confirmed marker values, printed ranges and saved research model scores to OpenAI. Your name, report file, date and profile are not sent. OpenAI may retain data under its API data policy. Research scores are unvalidated; AI output is not a diagnosis.</p>
          <button type="button" className="lx-btn lx-btn-ghost" disabled={aiBusy} onClick={() => void generateAiSummary()}>{aiBusy ? 'Generating AI summary…' : aiSummary ? 'Generate again with OpenAI' : 'Generate summary with OpenAI'}</button>
          {aiSummary && <button type="button" className="lx-linkbtn" onClick={() => { stop(); setAiSummary(null); }}>Use local summary</button>}
          {aiSummary && <p>AI-generated summary. Confirm the values against your report.</p>}
          {aiError && <p className="lx-err" role="alert">{aiError}</p>}
        </div>

        {summary.watch.length > 0 && (
          <div className="vs-watch vs-line">
            <span className="vs-k">Worth watching</span>
            <div>{summary.watch.map((w) => (
              <button key={w.code} type="button" className={`vs-w ${w.level}`} onClick={() => onSelect(w.code)}><i />{w.name}<small>{w.why}</small></button>
            ))}</div>
          </div>
        )}
        {summary.recheck.length > 0 && <p className="vs-recheck vs-line"><span className="vs-k">Ask about rechecking</span>{summary.recheck.join(' · ')}</p>}

        <label className="vs-ai-consent"><input type="checkbox" checked={aiQuestions} onChange={e => { setAiQuestions(e.target.checked); if (!e.target.checked) { answerRequest.current?.abort(); setAnswerBusy(false); } }} /> <span>Use OpenAI for report questions. Each question, confirmed values, printed ranges and saved research scores will be sent to OpenAI. Avoid names or identifying details in your question.</span></label>
        <form className="vs-ask vs-line" onSubmit={submit}>
          {canListen && (
            <button type="button" className={`vs-mic${listening ? ' is-on' : ''}`} onClick={listen} aria-label={listening ? 'Stop listening' : 'Ask with your voice'}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-7 9a7 7 0 0 0 14 0M12 19v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          )}
          <input className="lx-input" value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} placeholder={listening ? 'Listening…' : 'Ask: “what about hemoglobin?” or “what should I watch?”'} aria-label="Ask about your report" />
          <button type="submit" className="lx-btn lx-btn-primary" disabled={answerBusy}>{answerBusy ? 'Thinking…' : 'Ask'}</button>
        </form>
        {answerBusy && <button type="button" className="lx-linkbtn" onClick={() => { stop(); setMicMsg('Question cancelled.'); }}>Cancel question</button>}
        {micMsg && <p className="vs-mic-msg" role="status">{micMsg}</p>}
        {reply && (
          <div className="vs-reply" key={reply.q}>
            <small>You asked: {reply.q}</small>
            <p>{reply.a}</p>
          </div>
        )}
        <p className="vs-note">Built only from the values on your reports. Not a diagnosis. {canListen ? 'Tap the microphone for each question. Listening stops before the answer. Your browser’s speech recognition may send audio to its provider (in Chrome, Google).' : ''}</p>
      </div>
    </section>
  );
}
