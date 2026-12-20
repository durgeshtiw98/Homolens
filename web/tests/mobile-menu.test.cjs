const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
require.extensions['.tsx'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
const MobileMenu = require('../app/landing/MobileMenu.tsx').default;

test('mobile navigation starts collapsed and provides the main destinations', () => {
  const html = renderToStaticMarkup(React.createElement(MobileMenu));
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-label="Open navigation"/);
  assert.match(html, /hidden=""/);
  for (const path of ['/dashboard', '/upload', '/xray', '/#compare', '/#trends']) assert.ok(html.includes(`href="${path}"`), path);
});
