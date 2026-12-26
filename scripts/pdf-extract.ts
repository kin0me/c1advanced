// Usage: node scripts/pdf-extract.ts <file.pdf> <out-dir> [rotate] [split]
// Writes one text file and one PNG per page. "split" cuts double-page scans into left and right halves.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as mupdf from 'mupdf';

const [file, out, rotate = '0', split] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const doc = mupdf.Document.openDocument(fs.readFileSync(file), 'application/pdf');
for (let i = 0; i < doc.countPages(); i++) {
  const page = doc.loadPage(i);
  const name = path.join(out, String(i + 1).padStart(2, '0'));
  fs.writeFileSync(`${name}.txt`, page.toStructuredText('preserve-whitespace').asText());
  const m = mupdf.Matrix.concat(mupdf.Matrix.scale(1.9, 1.9), mupdf.Matrix.rotate(Number(rotate)));
  const [x0, y0, x1, y1] = mupdf.Rect.transform(page.getBounds(), m);
  const mid = (x0 + x1) / 2;
  const boxes: [string, mupdf.Rect][] = split ? [['L', [x0, y0, mid, y1]], ['R', [mid, y0, x1, y1]]] : [['', [x0, y0, x1, y1]]];
  for (const [suffix, box] of boxes) {
    const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, box.map(Math.round) as mupdf.Rect, false);
    pix.clear(255);
    const dev = new mupdf.DrawDevice(m, pix);
    page.run(dev, mupdf.Matrix.identity);
    dev.close();
    fs.writeFileSync(`${name}${suffix}.png`, pix.asPNG());
  }
}
console.log(file, doc.countPages(), 'pages');
