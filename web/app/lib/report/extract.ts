'use client';
// Report bytes stay in this browser. OCR may download its worker and English language data.
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { parseReport } from './parse';

export type Progress = (stage: string, pct: number) => void;
export type Extraction = { text: string; warnings: string[] };

type TextItem = { str: string; transform: number[] };

/** Group nearby text baselines without splitting them at arbitrary rounding boundaries. */
export function textItemsToLines(items: TextItem[]): string {
  const rows: { y: number; items: { x: number; s: string }[] }[] = [];
  const sorted = items.filter(it => it.str.trim()).sort((a, b) => b.transform[5] - a.transform[5]);
  for (const it of sorted) {
    const y = it.transform[5];
    let row = rows.find(r => Math.abs(r.y - y) <= 2);
    if (!row) { row = { y, items: [] }; rows.push(row); }
    row.items.push({ x: it.transform[4], s: it.str });
  }
  return rows.map(row => row.items.sort((a, b) => a.x - b.x).map(it => it.s).join(' ')).join('\n');
}

/** OCR each page independently; scan-only pages can follow a selectable cover page. */
export function pageNeedsOcr(text: string): boolean {
  return text.trim().length < 40 || parseReport(text).results.length === 0;
}

export async function extractText(file: File, onProgress: Progress): Promise<Extraction> {
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return pdfText(file, onProgress);
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/.test(name)) {
    onProgress('Loading text reader', 10);
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng', 1, { logger: m => { if (m.status === 'recognizing text') onProgress('Reading the photo', 15 + m.progress * 70); } });
      try { return { text: (await worker.recognize(file)).data.text, warnings: [] }; }
      finally { await worker.terminate(); }
    } catch { throw new Error('Could not start photo text recognition. Check your internet connection and try again; the reader downloads its language files on first use.'); }
  }
  if (/\.(txt|csv|tsv)$/.test(name) || file.type.startsWith('text/')) {
    onProgress('Reading text', 60);
    const text = await file.text();
    return { text: /\.(csv|tsv)$/.test(name) ? text.replace(/[,\t;]+/g, ' ') : text, warnings: [] };
  }
  throw new Error('This file type is not supported. Use a PDF, a photo (JPG or PNG), or a CSV/TXT file.');
}

async function pdfText(file: File, onProgress: Progress): Promise<Extraction> {
  onProgress('Opening PDF', 5);
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  let doc: PDFDocumentProxy;
  try { doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise; }
  catch (error) {
    if (error instanceof Error && /password/i.test(`${error.name} ${error.message}`)) throw new Error('This PDF is password-protected. Open and save an unlocked copy before trying again.');
    throw new Error('Could not open this PDF. Check that the file is valid and try again.');
  }
  const pageTexts: string[] = [];
  const scanPages: number[] = [];
  const warnings: string[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      onProgress(`Reading page ${p} of ${doc.numPages}`, 10 + (p / doc.numPages) * 35);
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const items = content.items.filter((it): it is typeof it & TextItem => 'str' in it);
      const text = textItemsToLines(items);
      pageTexts[p - 1] = text;
      if (pageNeedsOcr(text)) scanPages.push(p);
    }
    if (scanPages.length) {
      let worker: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> | undefined;
      try {
        onProgress('Loading text reader for scanned pages', 48);
        const { createWorker } = await import('tesseract.js');
        worker = await createWorker('eng');
        for (let i = 0; i < scanPages.length; i++) {
          const p = scanPages[i];
          onProgress(`Scanning page ${p} of ${doc.numPages}`, 50 + (i / scanPages.length) * 30);
          try {
            const page = await doc.getPage(p);
            const image = await renderPage(page);
            const result = await worker.recognize(image);
            // Put the extracted text first; the parser keeps the first match for each marker.
            pageTexts[p - 1] = `${pageTexts[p - 1]}\n${result.data.text}`;
          } catch { warnings.push(`Page ${p} could not be read with text recognition. Check it against your report and enter missing values manually.`); }
        }
      } catch {
        warnings.push(`Could not start text recognition for page${scanPages.length === 1 ? '' : 's'} ${scanPages.join(', ')}. Check your internet connection; the reader downloads its language files on first use.`);
      } finally { if (worker) await worker.terminate(); }
    }
    return { text: pageTexts.join('\n'), warnings };
  } finally { await doc.destroy(); }
}

async function renderPage(page: PDFPageProxy): Promise<Blob> {
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create a canvas for this page.');
  try {
    await page.render({ canvasContext: context, viewport }).promise;
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not render page.')), 'image/png'));
  } finally { canvas.width = 0; canvas.height = 0; }
}
