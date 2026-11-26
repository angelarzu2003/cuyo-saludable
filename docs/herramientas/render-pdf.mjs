// Uso: node render-pdf.mjs <entrada.md> <salida.pdf> "<pie de página>" <carpetaBase>
import { chromium } from 'playwright-core';
import { marked } from 'marked';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [input, output, footer, baseDir] = process.argv.slice(2);
const md = fs.readFileSync(input, 'utf8');
const docKind = footer.split('·').slice(1).join('·').trim() || 'Documento';

const slug = (text) => text.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-');
const renderer = new marked.Renderer();
renderer.heading = function ({ tokens, depth }) {
  const text = this.parser.parseInline(tokens);
  if (depth === 1) {
    return `<header class="cover"><div class="kicker">Cuyo Saludable &nbsp;|&nbsp; ${docKind}</div>` +
      `<h1 id="${slug(text)}">${text}</h1>` +
      `<div class="cover-meta">Angel Arzu Herrera Sierra · Ionic + Angular · API REST en PHP · MySQL</div></header>\n`;
  }
  return `<h${depth} id="${slug(text)}">${text}</h${depth}>\n`;
};
renderer.code = ({ text, lang }) =>
  lang === 'mermaid'
    ? `<div class="mermaid-box"><pre class="mermaid">${text.replace(/</g, '&lt;')}</pre></div>`
    : `<pre><code>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</code></pre>`;
const body = marked.parse(md, { renderer, gfm: true });

const mermaidJs = pathToFileURL(path.resolve('node_modules/mermaid/dist/mermaid.min.js')).href;
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<base href="${pathToFileURL(path.resolve(baseDir)).href}/">
<style>
  @page { size: A4; margin: 16mm 14mm 18mm; }
  :root { --green: #2e9e6b; --green-dark: #1f7a52; --green-soft: #e8f5ee; --ink: #1f2328; --line: #d5dde3; }
  body { font: 10.5pt/1.55 "Segoe UI", system-ui, sans-serif; color: var(--ink); }
  .cover { margin: 0 0 18px; padding: 22px 26px 18px; border-radius: 14px; color: #fff;
    background: linear-gradient(135deg, #1f7a52 0%, #2e9e6b 55%, #43a87a 100%);
    box-shadow: 0 6px 18px rgba(31, 122, 82, 0.25); break-inside: avoid; }
  .cover .kicker { font-size: 8.5pt; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.9; }
  .cover h1 { margin: 6px 0 10px; font-size: 21pt; line-height: 1.2; color: #fff; border: 0; }
  .cover .cover-meta { padding-top: 8px; font-size: 9pt; border-top: 1px solid rgba(255, 255, 255, 0.4); opacity: 0.95; }
  h2 { font-size: 14.5pt; margin: 26px 0 12px; padding: 7px 12px; color: var(--green-dark);
    background: linear-gradient(90deg, var(--green-soft) 0%, rgba(232, 245, 238, 0) 85%);
    border-left: 5px solid var(--green); border-radius: 4px; break-after: avoid; }
  h3 { font-size: 12pt; margin: 18px 0 8px; padding-bottom: 3px; color: var(--green-dark);
    border-bottom: 2px solid var(--green-soft); break-after: avoid; }
  h4 { font-size: 10.5pt; margin: 14px 0 6px; color: var(--green-dark); }
  strong { color: #111827; }
  table { border-collapse: separate; border-spacing: 0; width: 100%; margin: 10px 0 16px; font-size: 9pt;
    border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
  th { background: var(--green); color: #fff; font-weight: 600; text-align: left; }
  th, td { padding: 6px 9px; vertical-align: top; border-bottom: 1px solid var(--line); }
  td + td, th + th { border-left: 1px solid var(--line); }
  tbody tr:nth-child(even) td { background: #f6faf8; }
  tbody tr:last-child td { border-bottom: 0; }
  tr, img, pre, .mermaid-box, blockquote { break-inside: avoid; }
  td img { width: 100%; max-width: 230px; border: 1px solid var(--line); border-radius: 8px; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08); }
  code { font: 8.6pt Consolas, monospace; color: #0f5132; background: #e9f5ef; padding: 1px 5px; border-radius: 4px; }
  th code { color: #fff; background: rgba(255, 255, 255, 0.2); }
  h2 code, h3 code, h4 code { font-size: 1em; font-weight: 700; color: var(--green-dark); background: rgba(255, 255, 255, 0.7); padding: 1px 8px; border: 1px solid #b7dcc8; }
  pre { background: #1e293b; border-radius: 8px; padding: 12px 14px; overflow: hidden; white-space: pre-wrap; border-left: 4px solid var(--green); }
  pre code { color: #e2e8f0; background: none; padding: 0; font-size: 8.3pt; line-height: 1.5; }
  blockquote { margin: 12px 0; padding: 10px 16px; color: #1f2937; background: #f1f8f4;
    border: 1px solid #cfe8da; border-left: 5px solid var(--green); border-radius: 8px; }
  blockquote p { margin: 4px 0; }
  ul li::marker, ol li::marker { color: var(--green); font-weight: 700; }
  li { margin: 2px 0; }
  a { color: #0b6bcb; text-decoration: none; }
  hr { border: 0; height: 2px; margin: 22px 0; background: linear-gradient(90deg, var(--green), rgba(46, 158, 107, 0)); }
  .mermaid-box { margin: 10px 0 16px; text-align: center; }
  .mermaid svg { max-width: 100% !important; height: auto; }
</style></head><body>${body}
<script src="${mermaidJs}"></script>
<script>
  mermaid.initialize({ startOnLoad: false, theme: 'base', fontFamily: 'Segoe UI, sans-serif',
    themeVariables: { primaryColor: '#e8f5ee', primaryBorderColor: '#2e9e6b', primaryTextColor: '#1f2328',
      lineColor: '#4b5563', secondaryColor: '#fff7e0', tertiaryColor: '#f1f5f9', fontSize: '14px' },
    flowchart: { htmlLabels: true, curve: 'basis' } });
  window.__done = mermaid.run({ querySelector: '.mermaid' }).then(() => 'ok', (e) => 'error: ' + e.message);
</script></body></html>`;

const tmp = path.join(path.dirname(path.resolve(output)), '.render-tmp.html');
fs.writeFileSync(tmp, html);
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 760, height: 1100 } });
await page.goto(pathToFileURL(tmp).href);
const status = await page.evaluate(() => window.__done ?? 'ok');
const errors = await page.locator('.mermaid:has-text("Syntax error")').count();
await page.waitForLoadState('networkidle');
await page.pdf({
  path: output,
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: `<div style="width:100%;margin:0 14mm;padding-bottom:3px;display:flex;justify-content:space-between;font:7.5px 'Segoe UI';color:#1f7a52;border-bottom:0.5px solid #b7dcc8"><span>CUYO SALUDABLE</span><span>${docKind}</span></div>`,
  footerTemplate: `<div style="width:100%;margin:0 14mm;display:flex;justify-content:space-between;font:8px 'Segoe UI';color:#57606a"><span>${footer}</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`,
  margin: { top: '16mm', bottom: '18mm', left: '14mm', right: '14mm' },
});
await browser.close();
fs.rmSync(tmp);
console.log(`mermaid: ${status}, diagramas con error: ${errors} -> ${path.basename(output)}`);
if (errors > 0 || status !== 'ok') process.exitCode = 1;
