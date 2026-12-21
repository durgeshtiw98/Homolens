const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

// Load the application's pure TypeScript reader without a separate test dependency.
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, esModuleInterop: true, resolveJsonModule: true } });
  module._compile(compiled.outputText, filename);
};
const { parseReport, parseLine, manualResult } = require('../app/lib/report/parse.ts');
const { textItemsToLines, pageNeedsOcr } = require('../app/lib/report/extract.ts');

function syntheticPdf() {
  const streams = [
    'BT /F1 12 Tf 40 760 Td (Demo Diagnostics) Tj 0 -25 Td (Hemoglobin 11.6 g/dL 12.0 - 15.0) Tj 0 -25 Td (MCV 79 fL 83 - 101) Tj ET',
    'BT /F1 12 Tf 40 760 Td (A long selectable header with patient and laboratory details but the report body is scanned.) Tj ET',
  ];
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(streams[0])} >>\nstream\n${streams[0]}\nendstream`,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>',
    `<< /Length ${Buffer.byteLength(streams[1])} >>\nstream\n${streams[1]}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf='%PDF-1.4\n';const offsets=[0];
  for (let i=0;i<objects.length;i++) {offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}
  const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for(const offset of offsets.slice(1))pdf+=`${String(offset).padStart(10,'0')} 00000 n \n`;
  pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(pdf));
}

test('real PDF text is grouped into readable marker lines and pages are considered separately', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({data:syntheticPdf(),useSystemFonts:true}).promise;
  try {
    const pages = [];
    for (let i=1; i<=doc.numPages; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(textItemsToLines(content.items.filter(item => 'str' in item)));
    }
    const results = parseReport(pages[0]).results;
    assert.deepEqual(results.map(r => r.code), ['HGB', 'MCV']);
    assert.equal(results[0].value, 11.6);
    assert.equal(results[0].low, 12);
    assert.equal(pageNeedsOcr(pages[0]), false);
    assert.ok(pages[1].length > 40);
    assert.equal(pageNeedsOcr(pages[1]), true);
  } finally { await doc.destroy(); }
});

test('nearby baselines form a row without crossing distinct lines', () => {
  const items=[{str:'11.6',transform:[1,0,0,1,120,100.9]},{str:'Hemoglobin',transform:[1,0,0,1,10,99.1]},{str:'MCV',transform:[1,0,0,1,10,85]}];
  assert.equal(textItemsToLines(items), 'Hemoglobin 11.6\nMCV');
});

test('unverified units and absent printed ranges cannot become normal results', () => {
  const result = parseLine('Hemoglobin 11.6 12.0 - 15.0');
  assert.ok(result);
  assert.equal(result.sure, false);
  assert.equal(result.rangeSource, 'none');
  assert.equal(result.status, 'unknown');
  assert.equal(manualResult('HGB', 11.6).status, 'unknown');
  assert.equal(parseLine('TSH 4 MIU/L 0.5 - 5'), null);
});

test('analyte-specific conversions use the correct direction and retain BUN as a separate test', () => {
  const cases = [
    ['Creatinine 88.4 umol/L', 'CREA', 1],
    ['Uric acid 59.48 umol/L', 'URIC', 1],
    ['Cholesterol 5 mmol/L', 'CHOL', 193.35],
    ['Triglycerides 2 mmol/L', 'TG', 177.14],
    ['Vitamin B12 73.8 pmol/L', 'B12', 100.027],
    ['Urine albumin creatinine ratio 1 mg/mmol', 'UACR', 8.84],
    ['Blood urea nitrogen 10 mg/dL', 'BUN', 10],
    ['Urea 21.4 mg/dL', 'UREA', 21.4],
  ];
  for (const [line, code, expected] of cases) {
    const parsed = parseLine(line);
    assert.equal(parsed?.code, code, line);
    assert.equal(parsed?.sure, true, line);
    assert.ok(Math.abs(parsed.value - expected) < 0.002, line);
  }
});
