const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
require.extensions['.tsx'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
const ResearchResultCard = require('../app/components/ResearchResultCard.tsx').default;
const render = item => renderToStaticMarkup(React.createElement(ResearchResultCard, { item }));

test('visualizes the returned score and relative signed feature contributions', () => {
  const html = render({ model: 'sugar', test: 'HbA1c test', status: 'research_prediction', probability: .177, feature_contributions: [{ feature: 'age', value: 30, log_odds_contribution: -.2 }, { feature: 'hemoglobin', value: 12.2, log_odds_contribution: .4 }] });
  assert.match(html, /17\.7%/);
  assert.match(html, /width:17\.7%/);
  assert.match(html, /Decreases score/);
  assert.match(html, /Increases score/);
  assert.match(html, /width:50%/);
  assert.match(html, /do not show medical causes/);
});

test('does not plot a score for insufficient data or invalid probabilities', () => {
  for (const item of [{ model: 'kidney', test: 'Kidney', status: 'insufficient_data', reason: 'No relevant inputs' }, { model: 'iron', test: 'Iron', status: 'research_prediction', probability: 2 }]) {
    const html = render(item);
    assert.doesNotMatch(html, /lx-model-score-chart/);
    assert.match(html, /Insufficient data|Score unavailable/);
  }
});
