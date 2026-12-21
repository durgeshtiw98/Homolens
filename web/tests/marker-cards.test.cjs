const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
const MarkerCards = require('../app/components/MarkerCards.tsx').default;
const result = (value, status = 'in') => ({ code: 'HGB', name: 'Hemoglobin', value, unit: 'g/dL', low: 12, high: 15.5, status, sure: true });
const report = (id, date, value, status) => ({ id, date, fileName: `${id}.pdf`, results: [result(value, status)] });
const render = (reports, selected) => renderToStaticMarkup(React.createElement(MarkerCards, { results: selected.results, reports, report: selected, active: 'HGB', onSelect: () => {} }));
const pointCount = html => (/<polyline points="([^"]*)"/.exec(html)?.[1].trim().split(/\s+/).length ?? 0);

test('a single saved result does not invent a trend', () => {
  const first = report('first', '2026-01-01', 17, 'high');
  const html = render([first], first);
  assert.doesNotMatch(html, /<polyline/);
  assert.match(html, /aria-pressed="true"/);
});

test('in-range markers show as compact chips without a trend line', () => {
  const first = report('first', '2026-01-01', 13);
  const second = report('second', '2026-06-01', 14);
  const html = render([first, second], second);
  assert.match(html, /class="mk-chip in is-selected"/);
  assert.doesNotMatch(html, /<polyline/);
});

test('flagged marker lines use comparable saved results only up to the selected report', () => {
  const first = report('first', '2026-01-01', 16, 'high');
  const second = report('second', '2026-06-01', 17, 'high');
  const future = report('future', '2026-12-01', 18, 'high');
  const html = render([first, second, future], second);
  assert.match(html, /<polyline/);
  assert.equal(pointCount(html), 2);
});
