/** Keeps the browser's speech recognition open for a whole conversation instead of one question. */
export type Recognizer = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort?(): void;
  onresult: ((e: { resultIndex?: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: unknown) => void) | null;
};
type Handlers = {
  onReady(): void;
  onInterim(text: string): void;
  onFinal(text: string): void;
  onOff(reason: 'user' | 'idle' | 'blocked' | 'no-mic' | 'network' | 'failed'): void;
};
type Options = { lang: string; settle?: number; idle?: number; restart?: number };

export function createEars(make: new () => Recognizer, on: Handlers, { lang, settle = 550, idle = 40_000, restart = 250 }: Options) {
  let wanted = false, rec: Recognizer | null = null, said = '', quickEnds = 0, startedAt = 0;
  let settleTimer: ReturnType<typeof setTimeout> | null = null, idleTimer: ReturnType<typeof setTimeout> | null = null, restartTimer: ReturnType<typeof setTimeout> | null = null;
  const clear = (t: ReturnType<typeof setTimeout> | null) => { if (t !== null) clearTimeout(t); return null; };

  function drop() {
    const old = rec; rec = null;
    if (!old) return;
    old.onresult = old.onend = old.onerror = null;
    try { if (old.abort) old.abort(); else old.stop(); } catch { /* already stopped */ }
  }
  function off(reason: Parameters<Handlers['onOff']>[0]) {
    if (!wanted) return;
    wanted = false; said = '';
    settleTimer = clear(settleTimer); idleTimer = clear(idleTimer); restartTimer = clear(restartTimer);
    drop();
    on.onOff(reason);
  }
  /** Any sign of life keeps the microphone on; long silence turns it off. */
  function touch() { idleTimer = clear(idleTimer); if (wanted) idleTimer = setTimeout(() => off('idle'), idle); }

  function open() {
    if (!wanted) return;
    const r = new make(); rec = r;
    r.lang = lang; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = (e) => {
      if (rec !== r) return;
      quickEnds = 0; touch();
      let interim = '';
      for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
        const text = e.results[i][0]?.transcript ?? '';
        if (e.results[i].isFinal) said = `${said} ${text}`.trim(); else interim += text;
      }
      const all = `${said} ${interim}`.trim();
      if (all) on.onInterim(all);
      // A short pause ends the question, so one sentence cut in two still arrives whole.
      settleTimer = clear(settleTimer);
      if (said && !interim) settleTimer = setTimeout(() => { const text = said; said = ''; if (text) on.onFinal(text); }, settle);
    };
    r.onerror = (e) => {
      if (rec !== r) return;
      const why = (e as { error?: string }).error;
      if (why === 'not-allowed' || why === 'service-not-allowed') off('blocked');
      else if (why === 'audio-capture') off('no-mic');
      else if (why === 'network') off('network');
      // no-speech and aborted are normal pauses: onend reopens the microphone
    };
    r.onend = () => {
      if (rec !== r) return;
      rec = null;
      if (!wanted) return;
      quickEnds = Date.now() - startedAt < 1000 ? quickEnds + 1 : 0;
      if (quickEnds >= 5) { off('failed'); return; }
      restartTimer = setTimeout(open, restart);
    };
    startedAt = Date.now();
    try { r.start(); on.onReady(); } catch { off('failed'); }
  }

  return {
    start() { if (wanted) return; wanted = true; quickEnds = 0; touch(); open(); },
    stop() { off('user'); },
    /** Forget half-heard words, for example when the assistant starts talking. */
    forget() { said = ''; settleTimer = clear(settleTimer); },
    touch,
    get on() { return wanted; },
  };
}
