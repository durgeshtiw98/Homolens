const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

for (const name of ['TrendChart', 'ReportLine']) {
  test(`${name} calls animation hooks at the component level`, () => {
    const path = `app/components/${name}.tsx`;
    const source = ts.createSourceFile(path, fs.readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let found = 0;
    function visit(node) {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'useGSAP') {
        found++;
        let parent = node.parent;
        while (parent && !ts.isFunctionLike(parent)) parent = parent.parent;
        assert.ok(parent && ts.isFunctionDeclaration(parent) && parent.name?.text === name, `${path}:${source.getLineAndCharacterOfPosition(node.pos).line + 1} has a nested useGSAP hook`);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.ok(found > 0);
  });
}
