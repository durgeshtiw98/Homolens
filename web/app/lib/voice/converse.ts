import { BY_CODE, type Result } from '../report/parse';
import { META } from '../report/meta';
import { fmtDate, fmtValue, type StoredReport } from '../report/store';
import { markerHistory } from '../report/trend';
import type { Summary } from '../report/summary';

/**
 * Turns what someone typed or said into one short reply, using only their saved report.
 * It never diagnoses, explains causes or gives treatment advice.
 */
export type Action = 'stop' | 'end' | 'repeat' | 'full' | 'slower' | 'faster';
export type Reply = {
  text: string; // shown, and spoken when the question was spoken
  action?: Action;
  code?: string; // marker the reply is about, remembered for "has it changed?"
  chips?: string[];
  unknown?: boolean; // nothing in the report answers this
};
export type Context = { report: StoredReport; reports: StoredReport[]; summary: Summary; last?: string | null };

export const STARTERS = ['Is anything out of range?', 'What changed?', 'What should I watch?', 'What should I ask my doctor?'];

const clean = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9%+ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:ok|okay|hey|so|um|uh|well|please|hemolens|can you|could you|would you)\s+)+/;
const STOP = /^(?:(?:just|please|no)\s+)?(?:stop|stop it|stop talking|stop speaking|stop now|pause|quiet|be quiet|shut up|enough|thats enough|cancel|silence|wait|hold on|hush)(?: (?:please|now|it|stop))*$/;
const END = /^(?:bye|goodbye|bye bye|good night|stop listening|turn off|thats all|im done|no thanks|nothing else)(?: .{0,12})?$/;
const HELLO = /^(?:hi|hello|hey|hiya|yo|namaste|good morning|good afternoon|good evening|hello hello|hi there|hello there|hey there)(?: hemolens)?$/;

export const isStop = (said: string) => STOP.test(clean(said).replace(LEAD, ''));

/** The microphone also hears the assistant. True when most of the words heard are words it is saying. */
export function isEcho(heard: string, spoken: string) {
  const words = clean(heard).split(' ').filter(Boolean);
  if (!words.length) return true;
  const own = new Set(clean(spoken).split(' '));
  return words.filter((w) => own.has(w)).length / words.length >= 0.6;
}

// Every name a marker goes by, longest first so "hdl cholesterol" wins over "cholesterol".
const NAMES = (() => {
  const seen = new Map<string, string>();
  for (const [code, t] of Object.entries(BY_CODE)) {
    for (const name of [META[code]?.short ?? '', t.name, ...t.aliases, ...(META[code]?.extra ?? [])]) {
      const key = clean(name);
      if (key.length >= 3 || /^[a-z]\d$/.test(key) || key === 'hb') if (!seen.has(key)) seen.set(key, code);
    }
  }
  return [...seen].sort((a, b) => b[0].length - a[0].length);
})();
// Everyday words, tried only when no exact name matched.
const EVERYDAY: [RegExp, string[]][] = [
  [/\b(?:sugar|glucose|diabetes)\b/, ['HBA1C', 'GLU_F', 'GLU_R']],
  [/\bwhite (?:blood )?cells?\b/, ['WBC']],
  [/\bred (?:blood )?cells?\b/, ['RBC', 'HGB']],
  [/\bthyroid\b/, ['TSH', 'T4', 'T3']],
  [/\bkidneys?\b/, ['CREA', 'EGFR', 'UREA', 'BUN']],
  [/\bliver\b/, ['ALT', 'AST', 'ALP', 'BILI_T']],
  [/\biron\b/, ['FERR', 'IRON']],
];

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Which marker is meant: exact names first, then everyday words, then small spelling or hearing mistakes. */
export function findMarker(text: string, report: StoredReport): string | null {
  const t = ` ${clean(text)} `;
  for (const [name, code] of NAMES) if (t.includes(` ${name} `) || t.includes(` ${name}s `)) return code;
  for (const [re, codes] of EVERYDAY) if (re.test(t)) return codes.find((c) => report.results.some((r) => r.code === c)) ?? codes[0];
  let best: { code: string; d: number } | null = null;
  for (const word of t.trim().split(' ')) {
    if (word.length < 6) continue;
    for (const [name, code] of NAMES) {
      if (name.includes(' ') || name.length < 6) continue;
      const d = distance(word, name);
      if (d <= (name.length >= 8 ? 2 : 1) && (!best || d < best.d)) best = { code, d };
    }
  }
  return best?.code ?? null;
}

const out = (r: Result) => r.status === 'low' || r.status === 'high';
const num = (r: Result, x = r.value) => fmtValue(x, r.unit, META[r.code]?.dec ?? 1);
const list = (xs: string[]) => (xs.length < 2 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const range = (r: Result) => (r.low !== null && r.high !== null ? `${num(r, r.low)} to ${num(r, r.high)}` : r.high !== null ? `up to ${num(r, r.high)}` : r.low !== null ? `${num(r, r.low)} or more` : '');
const state = (r: Result) => (r.status === 'in' ? 'in range' : r.status === 'low' ? 'below range' : r.status === 'high' ? 'above range' : 'with no range to compare');
const isAre = (r: Result) => (/s$/i.test(r.name) ? 'are' : 'is');
const named = (r: Result) => `${r.name} at ${num(r)}${r.unit === '%' ? '%' : ''}`;

/** The two-sentence version of the report. */
export function brief(report: StoredReport): string {
  const usable = report.results.filter((r) => r.sure && Number.isFinite(r.value));
  const bad = usable.filter(out), ok = usable.filter((r) => r.status === 'in').length;
  if (!usable.length) return 'I have no confirmed results on this report.';
  if (!bad.length) return ok ? `Nothing is out of range. ${ok} of your ${usable.length} results are normal.` : 'This report has no ranges to compare your results with.';
  const shown = bad.slice(0, 3).map((r) => `${named(r)}, ${r.status}`);
  return `${bad.length} of your ${usable.length} results ${bad.length === 1 ? 'is' : 'are'} out of range: ${shown.join('; ')}${bad.length > 3 ? `; and ${bad.length - 3} more` : ''}.`;
}

function aboutMarker(r: Result, t: string, ctx: Context): string {
  const history = markerHistory(ctx.reports.filter((x) => x.date <= ctx.report.date), r);
  const before = history.length > 1 ? history[history.length - 2] : null;
  const trend = () => {
    if (!before) return `This is your only saved ${r.name} result, so I can’t compare it yet.`;
    const d = r.value - before.result.value;
    return Math.abs(d) < 1e-9 ? `${r.name} ${isAre(r)} the same as on ${fmtDate(before.date)}: ${num(r)}.` : `${r.name} went ${d > 0 ? 'up' : 'down'} from ${num(r, before.result.value)} to ${num(r)} since ${fmtDate(before.date)}. It is ${state(r)}.`;
  };
  const value = `${r.name} ${isAre(r)} ${num(r)}${r.unit === '%' ? '%' : ''}, ${state(r)}.`;
  if (/\b(?:why|cause|causes|caused|reason)\b/.test(t)) return `${value} A report can’t show the reason. That’s a good question for your doctor.`;
  if (/\b(?:chang\w*|trend|before|last time|compare|since|went|gone|going|moved?|better|worse|history)\b/.test(t)) return trend();
  if (/\b(?:mean|means|meaning|does|do|what is a|explain|definition|for)\b/.test(t) || /^what is (?:it|that|this)$/.test(t)) return `${META[r.code]?.about ?? `${r.name} ${isAre(r)} one of the tests on your report.`} Yours is ${num(r)}${r.unit === '%' ? '%' : ''}, ${state(r)}.`;
  if (/\b(?:more|detail|details)\b/.test(t)) return `${META[r.code]?.about ?? ''} ${trend()}`.trim();
  return range(r) ? `${value} The range is ${range(r)}.` : value;
}

export function converse(said: string, ctx: Context): Reply {
  const full = clean(said);
  const t = full.replace(LEAD, '') || full;
  const { report, summary } = ctx;

  if (STOP.test(t)) return { text: '', action: 'stop' };
  if (END.test(t)) return { text: 'Okay, bye.', action: 'end' };
  if (/\b(?:chest pain|cant breathe|cannot breathe|trouble breathing|passed out|fainted|stroke|heart attack|severe bleeding|bleeding heavily|kill myself|suicidal|suicide|overdose)\b/.test(t)) {
    return { text: 'That could be an emergency. Please call your local emergency number or get help from someone near you right now.' };
  }
  if (HELLO.test(full) || HELLO.test(t)) return { text: 'Hi! What would you like to know?', chips: STARTERS };
  if (/^how are you\b/.test(t)) return { text: 'Doing well, thanks. What would you like to know?', chips: STARTERS };
  if (/^(?:thanks|thank you|thx|cool|great|nice|perfect|got it|okay|ok|alright|good)(?: (?:so much|you|very much|a lot|thanks|then))?$/.test(full)) return { text: 'You’re welcome.' };
  if (/^(?:yes|yeah|yep|sure|no|nope)$/.test(t)) return { text: 'What would you like to know?', chips: STARTERS };
  if (/^(?:repeat|repeat that|say (?:that|it) again|again|what|pardon|sorry|come again|what did you say)$/.test(t)) return { text: '', action: 'repeat' };
  if (/\b(?:slower|slow down|too fast)\b/.test(t)) return { text: 'Okay, slower.', action: 'slower' };
  if (/\b(?:faster|speed up|too slow)\b/.test(t)) return { text: 'Okay, faster.', action: 'faster' };
  if (/\b(?:who are you|what are you|what can you do|what can i (?:ask|say)|help me|how do(?:es)? (?:this|you) work)\b/.test(t) || t === 'help') {
    return { text: 'I answer short questions about this report. Name a test, or pick one of these.', chips: STARTERS };
  }
  if (/\b(?:full|whole|entire|complete) (?:report|summary)\b|\bread (?:me )?(?:everything|it all|all of it)\b/.test(t)) return { text: '', action: 'full' };
  if (/\b(?:medicines?|medications?|tablets?|pills?|dose|supplements?|treat|treatment|cure|diet|eat|food|exercise)\b/.test(t)) {
    return { text: 'I can’t advise on food, medicine or treatment. Your doctor can, with this report in hand.', chips: ['What should I ask my doctor?'] };
  }

  // a marker by name, or the last one when the question points back to it
  const code = findMarker(t, report);
  const pointsBack = /\b(?:it|its|that|this one|that one|more|why|normal|range)\b/.test(t) && !/\b(?:report|anything|everything|out of range|all)\b/.test(t) && t.split(' ').length <= 9;
  const about = code ?? (pointsBack ? ctx.last ?? null : null);
  if (about) {
    const r = report.results.find((x) => x.code === about);
    if (!r) return { text: `${META[about]?.short ?? BY_CODE[about]?.name ?? 'That test'} isn’t on this report.`, chips: STARTERS.slice(0, 2) };
    if (!r.sure) return { text: `I found ${r.name}, but its unit needs checking first.`, code: about };
    return { text: aboutMarker(r, t, ctx), code: about, chips: [`What ${/s$/i.test(r.name) ? 'do' : 'does'} ${r.name} do?`, 'Has it changed?'] };
  }

  const bad = report.results.filter((r) => r.sure && out(r));
  if (/\b(?:chang\w*|different|compare\w*|since last|last time|better|worse|trend|improv\w*)\b/.test(t)) {
    const prev = ctx.reports.filter((r) => r.date < report.date).at(-1);
    if (!prev) return { text: 'This is your earliest saved report, so there is nothing to compare it with yet.' };
    const crossed = report.results.flatMap((r) => { const p = prev.results.find((x) => x.code === r.code && x.unit === r.unit && x.sure); return r.sure && p && p.status !== r.status && p.status !== 'unknown' && r.status !== 'unknown' ? [`${r.name} moved ${out(r) ? 'out of' : 'back into'} range`] : []; });
    return { text: crossed.length ? `Since ${fmtDate(prev.date)}: ${list(crossed.slice(0, 3))}${crossed.length > 3 ? `, plus ${crossed.length - 3} more` : ''}.` : `Since ${fmtDate(prev.date)}, nothing moved in or out of range.` };
  }
  if (/\b(?:watch|worr\w*|concern\w*|attention|careful|future|risk\w*|keep an eye)\b/.test(t)) {
    const w = summary.watch.slice(0, 3);
    return { text: w.length ? `${w.map((x) => `${x.name}: ${x.why.toLowerCase()}`).join('. ')}.` : 'Nothing stands out. No result is out of range or right at an edge.', code: w[0]?.code };
  }
  if (/\b(?:doctor|question|questions|appointment)\b/.test(t)) return { text: `You could ask: ${summary.questions[0]}`, chips: ['What should I watch?'] };
  if (/\b(?:retest|recheck|repeat|next test|which tests?|what tests?|test again)\b/.test(t)) return { text: summary.recheck.length ? `You could ask your doctor about ${list(summary.recheck)}.` : 'Nothing here points to a test to repeat. Your doctor can say when the next check is due.' };
  if (/\b(?:when|date|how old)\b/.test(t)) return { text: `This report is from ${fmtDate(report.date)}.` };
  if (/\b(?:how many)\b/.test(t)) return { text: `${report.results.length} results, ${bad.length ? `${bad.length} out of range` : 'none out of range'}.` };
  if (/\b(?:out of range|outside|abnormal|normal|high|low|wrong|bad|problem|problems|okay|ok|fine|good|healthy|summary|summarize|summarise|overview|report|results?|explain|going on|how am i)\b/.test(t)) {
    return { text: brief(report), code: bad[0]?.code, chips: bad.length ? [`Tell me about ${bad[0].name}`, 'What changed?'] : ['What changed?', 'What should I watch?'] };
  }
  return { text: 'I didn’t get that. Try a test name, like hemoglobin.', chips: STARTERS.slice(0, 3), unknown: true };
}
