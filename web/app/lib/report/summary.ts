import type { Result } from './parse';
import { META, type Category } from './meta';
import { fmtDate, fmtValue, type StoredReport } from './store';
import { markerHistory } from './trend';
import type { Profile } from './profile';

/**
 * Plain-language summary of the latest report, built only from the report's own values.
 * It describes and points to questions; it never diagnoses or tells anyone what to do.
 */
export type WatchItem = { code: string; name: string; why: string; level: 'out' | 'edge' | 'trend' };
export type Summary = {
  sentences: string[]; // spoken in order
  watch: WatchItem[];
  recheck: string[]; // tests to ask about rechecking
  questions: string[];
};

const out = (r: Result) => r.status === 'low' || r.status === 'high';
const dec = (r: Result) => META[r.code]?.dec ?? 1;
const n = (r: Result, x: number) => fmtValue(x, r.unit, dec(r));
const v = (r: Result, x: number) => `${n(r, x)} ${spokenUnit(r.unit)}`;
const UNIT_WORDS: Record<string, string> = {
  "%": "percent", "/uL": "per microlitre", "g/dL": "grams per decilitre", "g/L": "grams per litre", "mg/dL": "milligrams per decilitre",
  "mmol/L": "millimoles per litre", "umol/L": "micromoles per litre", "fL": "femtolitres", "pg": "picograms", "U/L": "units per litre",
  "ng/mL": "nanograms per millilitre", "pg/mL": "picograms per millilitre", "mIU/L": "milli units per litre", "uIU/mL": "micro units per millilitre",
  "x10^6/uL": "million per microlitre", "mm/hr": "millimetres per hour", "mg/L": "milligrams per litre", "ng/dL": "nanograms per decilitre",
};
function spokenUnit(u: string) {
  return UNIT_WORDS[u] ?? u;
}
function rangeWords(r: Result) {
  if (r.low !== null && r.high !== null) return `${n(r, r.low)} to ${n(r, r.high)}`;
  if (r.high !== null) return `up to ${v(r, r.high)}`;
  if (r.low !== null) return `${v(r, r.low)} or more`;
  return '';
}
/** Where a value sits inside its range, 0 = low limit, 1 = high limit. */
function pos(r: Result) {
  if (r.low === null || r.high === null || r.high <= r.low) return null;
  return (r.value - r.low) / (r.high - r.low);
}

const RECHECK: Partial<Record<Category, string>> = {
  'Blood count': 'a repeat complete blood count (CBC)',
  Sugar: 'a repeat blood sugar or HbA1c test',
  Lipids: 'a repeat lipid profile',
  Liver: 'repeat liver function tests',
  Kidney: 'repeat kidney function tests',
  Iron: 'repeat iron studies',
  Thyroid: 'a repeat thyroid test',
  'Vitamins & minerals': 'a repeat vitamin or mineral level',
  Electrolytes: 'repeat electrolytes',
};

export function buildSummary(report: StoredReport, reports: StoredReport[], profile: Profile): Summary {
  const results = report.results.filter((r) => r.sure && Number.isFinite(r.value));
  const i = reports.findIndex((r) => r.id === report.id);
  const upTo = i >= 0 ? reports.slice(0, i + 1) : [report];
  const prev = i > 0 ? reports[i - 1] : null;
  const flagged = results.filter(out);
  const inRange = results.filter((r) => r.status === 'in');
  const s: string[] = [];
  const watch: WatchItem[] = [];

  // 1. overview
  const who = profile.age || profile.sex ? ` for a ${profile.age ? `${profile.age} year old ` : ''}${profile.sex ?? 'person'}` : '';
  s.push(`Here is your report from ${fmtDate(report.date)}${who}.`);
  s.push(`It has ${results.length} results. ${inRange.length} ${inRange.length === 1 ? 'is' : 'are'} inside the normal range${flagged.length ? `, and ${flagged.length} ${flagged.length === 1 ? 'is' : 'are'} outside it` : ''}.`);

  // 2. what is outside range
  for (const r of flagged) {
    const about = META[r.code]?.about;
    s.push(`${r.name} is ${v(r, r.value)}, which is ${r.status === "low" ? "below" : "above"} the normal range of ${rangeWords(r)}.${about ? ` ${about}` : ''}`);
    watch.push({ code: r.code, name: r.name, why: `${r.status === 'low' ? 'Below' : 'Above'} range at ${fmtValue(r.value, r.unit, dec(r))} ${r.unit}`, level: 'out' });
  }
  if (!flagged.length) s.push('Nothing on this report is outside its range.');

  // 3. what changed since the previous report
  if (prev) {
    const moved = results.flatMap((r) => {
      const p = prev.results.find((x) => x.code === r.code && x.unit === r.unit && x.sure);
      return p && p.status !== r.status ? [{ r, p }] : [];
    });
    if (moved.length) {
      for (const { r, p } of moved) {
        s.push(`${r.name} ${out(r) ? `moved ${r.status === 'low' ? 'below' : 'above'} the range` : 'came back into the range'} since ${fmtDate(prev.date)}, going from ${n(r, p.value)} to ${v(r, r.value)}.`);
      }
    } else {
      s.push(`Compared with ${fmtDate(prev.date)}, no result changed between normal and outside range.`);
    }
  }

  // 4. in range but close to a limit
  const edge = inRange.filter((r) => { const p = pos(r); return p !== null && (p < 0.1 || p > 0.9); });
  for (const r of edge) {
    const p = pos(r)!;
    watch.push({ code: r.code, name: r.name, why: `In range but near the ${p < 0.5 ? 'low' : 'high'} end`, level: 'edge' });
  }
  if (edge.length) s.push(`${list(edge.map((r) => r.name))} ${edge.length === 1 ? 'is' : 'are'} inside the range but close to ${edge.length === 1 ? 'its' : 'their'} edge, so ${edge.length === 1 ? 'it is' : 'they are'} worth keeping an eye on next time.`);

  // 5. steady drift across three or more reports toward a limit
  for (const r of results) {
    const h = markerHistory(upTo, r).map((t) => t.result.value);
    if (h.length < 3) continue;
    const last3 = h.slice(-3);
    const up = last3[0] < last3[1] && last3[1] < last3[2];
    const down = last3[0] > last3[1] && last3[1] > last3[2];
    const p = pos(r);
    if (p === null || (!up && !down)) continue;
    if ((up && p > 0.6) || (down && p < 0.4)) {
      if (!watch.some((w) => w.code === r.code)) watch.push({ code: r.code, name: r.name, why: `Has gone ${up ? 'up' : 'down'} three reports in a row`, level: 'trend' });
      s.push(`${r.name} has gone ${up ? 'up' : 'down'} on each of your last three reports and is now nearer the ${up ? 'high' : 'low'} end of its range.`);
    }
  }

  // 6. which tests to ask about rechecking
  const cats = new Set<Category>();
  for (const w of watch) { const c = META[w.code]?.cat; if (c && w.level !== 'edge') cats.add(c); }
  const recheck = [...cats].map((c) => RECHECK[c]).filter((x): x is string => !!x);
  if (recheck.length) s.push(`You could ask your doctor whether you need ${list(recheck)}, and when.`);
  else s.push('Nothing here points to a specific test to repeat. Your doctor can tell you when your next routine check is due.');

  // 7. profile note
  if (profile.sex || profile.age) {
    s.push('Your age and sex can change what counts as normal. This summary uses the ranges printed on your report, which your lab sets.');
  } else {
    s.push('You can add your age and sex below so this summary can mention them.');
  }
  s.push('This is not a diagnosis. Please talk it through with your doctor.');

  // questions to bring
  const questions: string[] = [];
  for (const r of flagged) questions.push(`My ${r.name} was ${r.status === 'low' ? 'lower' : 'higher'} than the range. What could explain that for me?`);
  for (const w of watch.filter((x) => x.level !== 'out')) questions.push(`My ${w.name} is ${w.level === 'edge' ? 'near the edge of its range' : 'moving in one direction'}. Is that something to watch?`);
  if (recheck.length) questions.push(`Should I have ${list(recheck)}, and when?`);
  if (!questions.length) {
    questions.push('All my results were in range. Is there anything on this report you would still like to keep an eye on?');
    questions.push('Based on my age and history, when should I have my next blood test, and which tests should it include?');
  }
  questions.push('Is there anything in my lifestyle, diet or medicines that could be affecting these results?');

  return { sentences: s, watch, recheck, questions };
}

/** Answer a short spoken or typed question from the same data. */
export function answer(q: string, report: StoredReport, reports: StoredReport[], summary: Summary): string {
  const text = q.toLowerCase();
  const hit = report.results.find((r) => text.includes(r.name.toLowerCase()) || (META[r.code]?.short && text.includes(META[r.code]!.short.toLowerCase())) || text.includes(r.code.toLowerCase()));
  if (hit) {
    const h = markerHistory(reports, hit);
    const about = META[hit.code]?.about ?? '';
    const where = hit.status === 'in' ? 'inside the normal range' : hit.status === 'low' ? "below the normal range" : hit.status === "high" ? "above the normal range" : 'shown without a range';
    const trend = h.length >= 2 ? ` Across your last ${h.length} reports it went from ${n(hit, h[0].result.value)} to ${n(hit, h[h.length - 1].result.value)}.` : '';
    return `${hit.name} is ${v(hit, hit.value)}, ${where}${rangeWords(hit) ? ` of ${rangeWords(hit)}` : ""}. ${about}${trend}`;
  }
  if (/watch|worr|care|concern|attention|future|risk/.test(text)) {
    return summary.watch.length ? `Worth watching: ${summary.watch.map((w) => `${w.name}, ${w.why.toLowerCase()}`).join('; ')}.` : 'Nothing on this report stands out to watch. Everything is inside its range and not near an edge.';
  }
  if (/test|recheck|repeat|next|again/.test(text)) {
    return summary.recheck.length ? `You could ask your doctor about ${list(summary.recheck)}.` : 'Nothing here points to a specific test to repeat. Ask your doctor when your next routine check is due.';
  }
  if (/question|doctor|ask/.test(text)) return `You could ask: ${summary.questions.slice(0, 3).join(' ')}`;
  if (/summar|overview|explain|what.*going on|how am i/.test(text)) return summary.sentences.slice(0, 4).join(' ');
  return 'I can tell you about any marker on this report, what to watch, or which tests to ask about. Try saying a marker name, like hemoglobin.';
}

function list(xs: string[]) {
  if (xs.length <= 1) return xs[0] ?? '';
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}
