// Turns report text into structured results. Pure functions, no I/O, so they are easy to test.
import catalog from './catalog.json';
import { META } from './meta';

export type Status = 'low' | 'high' | 'in' | 'unknown';

export type Result = {
  code: string;
  name: string; // display name
  value: number; // canonical unit
  unit: string; // canonical unit
  low: number | null;
  high: number | null;
  rangeSource: 'report' | 'typical' | 'none';
  status: Status;
  raw: string; // source line, for review
  sure: boolean; // false when the unit could not be confirmed
};

type Test = { code: string; name: string; aliases: string[]; canonical_unit: string; conversions: { units: string[]; factor: number; offset?: number }[] };
const TESTS: Test[] = (catalog as { tests: Test[] }).tests;
export const BY_CODE: Record<string, Test> = Object.fromEntries(TESTS.map((t) => [t.code, t]));

// ---------- names ----------
const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

type Alias = { code: string; key: string; re: RegExp };
const ALIASES: Alias[] = (() => {
  const seen = new Map<string, string>();
  for (const t of TESTS) {
    for (const a of [t.name, ...t.aliases, ...(META[t.code]?.extra ?? [])]) {
      const key = normName(a);
      if (key.length < 2) continue;
      if (!seen.has(key)) seen.set(key, t.code);
    }
  }
  return [...seen.entries()]
    .map(([key, code]) => ({
      code,
      key,
      // match on the raw line: tokens may be separated by any punctuation, and must not run into more letters
      re: new RegExp(`(?:^|[^a-z0-9])(${key.split(' ').join('[^a-z0-9]*')})(?![a-z0-9])`, 'i'),
    }))
    .sort((a, b) => b.key.length - a.key.length); // longest alias first: "hdl cholesterol" before "cholesterol"
})();

/** Find which test a line is about, and where its name ends in the line. */
function matchName(line: string): { code: string; end: number } | null {
  // ratios and derived lines would otherwise be read as the first marker they mention
  if (/ratio/i.test(line) && !/albumin|acr/i.test(line)) return null;
  if (/non[\s-]*hdl/i.test(line)) return null;
  let best: { code: string; start: number; end: number; len: number } | null = null;
  for (const a of ALIASES) {
    const m = a.re.exec(line);
    if (!m) continue;
    const start = m.index + m[0].length - m[1].length;
    if (start > 24) continue; // results tables put the name first
    if (!best || start < best.start || (start === best.start && a.key.length > best.len)) {
      best = { code: a.code, start, end: start + m[1].length, len: a.key.length };
    }
  }
  if (!best) return null;
  let code = best.code;
  // plain "glucose" lines: decide fasting vs random from the line text
  if (code === 'GLU_R' && /fast|fbs|\bfpg\b/i.test(line)) code = 'GLU_F';
  return { code, end: best.end };
}

// ---------- units ----------
const normUnit = (u: string) =>
  u
    .toLowerCase()
    .replace(/[µμ]/g, 'u')
    .replace(/³/g, '^3').replace(/⁶/g, '^6').replace(/²/g, '2')
    .replace(/\*/g, '^')
    .replace(/\s+/g, '')
    .replace(/^x/, '')
    .replace(/cumm|cu\.mm|mm3/g, 'ul')
    .replace(/mcg/g, 'ug')
    .replace(/gm\//g, 'g/')
    .replace(/meq\/l/g, 'mmol/l');

const UNIT_SYNONYMS: Record<string, string> = {
  'cells/ul': '/ul', 'ul': '/ul', '/ul': '/ul',
  'k/ul': '10^3/ul', 'thou/ul': '10^3/ul', '10^3/ul': '10^3/ul', '10e3/ul': '10^3/ul', '1000/ul': '10^3/ul', '1000cells/ul': '10^3/ul', '10^3cells/ul': '10^3/ul',
  'm/ul': 'million/ul', 'mill/ul': 'million/ul', 'million/ul': 'million/ul', 'mil/ul': 'million/ul', '10^6/ul': 'million/ul', '10e6/ul': 'million/ul',
  'iu/l': 'u/l', 'u/l': 'u/l',
  'uiu/ml': 'uiu/ml', 'miu/l': 'miu/l', 'mu/l': 'miu/l', 'miu/ml': 'uiu/ml__wrong',
  'ml/min/1.73m2': 'ml/min/1.73m2', 'ml/min': 'ml/min/1.73m2',
};

// "lakh/cumm" style counts are 100,000 per uL
const LAKH = /^lakhs?\/(?:ul|cumm|cu\.mm|mm3)$/i;

function convert(code: string, value: number, unitRaw: string): { value: number; ok: boolean } {
  const t = BY_CODE[code];
  if (!unitRaw) return { value, ok: false };
  // SI prefixes are case-sensitive: MIU is not mIU and must not be read as milli-IU.
  if (/\bM(?:IU|U|g|mol|eq)\b/.test(unitRaw)) return { value, ok: false };
  if (LAKH.test(unitRaw.replace(/[µμ]/g, 'u').replace(/\s+/g, ''))) return { value: value * 100000, ok: t.canonical_unit === '/uL' };
  let u = normUnit(unitRaw);
  u = UNIT_SYNONYMS[u] ?? u;
  for (const c of t.conversions) {
    for (const cu of c.units) {
      let k = normUnit(cu);
      k = UNIT_SYNONYMS[k] ?? k;
      if (k === u) return { value: value * c.factor + (c.offset ?? 0), ok: true };
    }
  }
  return { value, ok: false };
}

const UNIT_TOKEN = /^(?:(?:x\s*)?(?:10\s*[\^*e]?\s*[0-9³⁶]+|1000)\s*(?:cells?\s*)?\/\s*[a-zµμ.]+|[a-zµμ%/][a-z0-9µμ%/.^*³⁶²]*(?:\s*\/\s*1\.73\s*m(?:2|²))?)/i;

// ---------- numbers ----------
const NUM = String.raw`[-+]?\d+(?:\.\d+)?`;

function cleanLine(s: string) {
  return s
    .replace(/[–—−]/g, '-')
    .replace(/(\d),(?=\d{3}\b)/g, '$1') // 150,000 -> 150000
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parse one line into a result, or null when it is not a result line. */
export function parseLine(rawLine: string): Result | null {
  const line = cleanLine(rawLine);
  if (line.length < 3 || line.length > 220) return null;
  const hit = matchName(line);
  if (!hit) return null;

  let rest = line.slice(hit.end);
  // drop leading parentheses such as "(25-OH)" or "(Hb)" and separators
  rest = rest.replace(/^(?:\s*\([^)]*\)|\s*[:\-,|)\]])+\s*/, '').trim();
  // skip method words often printed before the value
  rest = rest.replace(/^(?:serum|plasma|whole blood|calculated|direct|edta|count|total|level)\b\s*:?\s*/i, '');

  // A censored value such as <0.1 is not an exact numeric measurement.
  if (/^[<>]/.test(rest)) return null;

  const valueMatch = rest.match(new RegExp(`^(?:[<>]=?\\s*)?(${NUM})`));
  if (!valueMatch) return null;
  const value = parseFloat(valueMatch[1]);
  if (!isFinite(value)) return null;
  let after = rest.slice(valueMatch[0].length).trim();

  let flag: 'H' | 'L' | null = null;
  const takeFlag = () => {
    const f = after.match(/^\*?\s*(H|L|High|Low)\b\s*/i);
    if (f) {
      flag = f[1].toUpperCase().startsWith('H') ? 'H' : 'L';
      after = after.slice(f[0].length);
    }
  };
  takeFlag();

  let unitRaw = '';
  const um = after.match(UNIT_TOKEN);
  if (um) {
    unitRaw = um[0].trim();
    after = after.slice(um[0].length).trim();
  }
  takeFlag();

  const test = BY_CODE[hit.code];
  let conv = convert(hit.code, value, unitRaw);
  if (!conv.ok && !unitRaw) {
    // Some reports print a unit after the range. Parse the whole token instead
    // of matching substrings such as /uL inside "1000 cells/uL".
    const range = after.match(new RegExp(`^(?:${NUM}\\s*(?:-|to)\\s*${NUM}|(?:<|>|up to|upto)\\s*=?\\s*${NUM})\\s*`, 'i'));
    if (range) {
      const trailingUnit = after.slice(range[0].length).match(UNIT_TOKEN)?.[0];
      if (trailingUnit) {
        const k = convert(hit.code, value, trailingUnit);
        if (k.ok) { conv = k; unitRaw = trailingUnit; }
      }
    }
  }
  // a unit we cannot map usually means a different measure (e.g. absolute neutrophil count): skip it
  if (!conv.ok && unitRaw) return null;

  // reference range: "a - b", "a to b", "< b", "> a", "up to b"
  let low: number | null = null;
  let high: number | null = null;
  const between = after.match(new RegExp(`(${NUM})\\s*(?:-|to)\\s*(${NUM})`));
  const lessThan = after.match(new RegExp(`(?:<|less than|up to|upto|below)\\s*=?\\s*(${NUM})`, 'i'));
  const moreThan = after.match(new RegExp(`(?:>|more than|greater than|above)\\s*=?\\s*(${NUM})`, 'i'));
  if (between) {
    low = parseFloat(between[1]);
    high = parseFloat(between[2]);
    if (low > high) [low, high] = [high, low];
  } else if (lessThan) {
    high = parseFloat(lessThan[1]);
  } else if (moreThan) {
    low = parseFloat(moreThan[1]);
  }
  const fromReport = (low !== null || high !== null) && conv.ok;
  if (fromReport) {
    if (low !== null) low = convert(hit.code, low, unitRaw).value;
    if (high !== null) high = convert(hit.code, high, unitRaw).value;
  } else {
    low = high = null;
  }

  const meta = META[hit.code];
  let rangeSource: Result['rangeSource'] = fromReport ? 'report' : 'none';
  const v = conv.value;
  let status: Status = 'unknown';
  if (low !== null || high !== null) status = low !== null && v < low ? 'low' : high !== null && v > high ? 'high' : 'in';
  const f = flag as 'H' | 'L' | null;
  if (status === 'unknown' && f) status = f === 'H' ? 'high' : 'low';

  return {
    code: hit.code,
    name: meta?.short ?? test.name,
    value: round(v),
    unit: test.canonical_unit,
    low: low === null ? null : round(low),
    high: high === null ? null : round(high),
    rangeSource,
    status,
    raw: rawLine.trim(),
    sure: conv.ok,
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Parse full report text. Keeps the first result per test. */
export function parseReport(text: string): { results: Result[]; date: string | null } {
  const results: Result[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const r = parseLine(line);
    if (r && !seen.has(r.code)) {
      seen.add(r.code);
      results.push(r);
    }
  }
  return { results, date: findDate(text) };
}

// ---------- dates ----------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function iso(y: number, m: number, d: number) {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseDate(s: string): string | null {
  let m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/(\d{1,2})[-/ ]([a-z]{3})[a-z]*[-/ ,]+(\d{2,4})/i);
  if (m && MONTHS.includes(m[2].toLowerCase())) return iso(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  m = s.match(/([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/i);
  if (m && MONTHS.includes(m[1].toLowerCase())) return iso(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return iso(+m[3], +m[2], +m[1]); // day first, as most non-US lab reports print it
  return null;
}

export function findDate(text: string): string | null {
  const lines = text.split(/\r?\n/);
  for (const key of [/collect|sample|drawn/i, /report|registered|received/i, /date/i]) {
    for (const l of lines) if (key.test(l)) { const d = parseDate(l); if (d) return d; }
  }
  for (const l of lines) { const d = parseDate(l); if (d) return d; }
  return null;
}

/** Recompute status after a user edits a value or range in the review step. */
export function withStatus(r: Result): Result {
  let status: Status = 'unknown';
  if (r.low !== null || r.high !== null) status = r.low !== null && r.value < r.low ? 'low' : r.high !== null && r.value > r.high ? 'high' : 'in';
  return { ...r, status };
}

/** Build a result typed in by hand. */
export function manualResult(code: string, value: number): Result {
  const t = BY_CODE[code];
  const m = META[code];
  return withStatus({
    code,
    name: m?.short ?? t.name,
    value,
    unit: t.canonical_unit,
    low: null,
    high: null,
    rangeSource: 'none',
    status: 'unknown',
    raw: 'Entered by hand',
    sure: true,
  });
}
