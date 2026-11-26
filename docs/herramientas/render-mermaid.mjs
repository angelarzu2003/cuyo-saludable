// Uso: node render-mermaid.mjs <entrada.mmd> <salida.png> [salida.svg]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [input, png, svg] = process.argv.slice(2);
const code = fs.readFileSync(input, 'utf8');
const mermaidJs = pathToFileURL(path.resolve('node_modules/mermaid/dist/mermaid.min.js')).href;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin: 0; padding: 24px; background: #fff; font-family: "Segoe UI", sans-serif; }
  #box { display: inline-block; }
</style></head><body><div id="box"><pre class="mermaid">${code.replace(/</g, '&lt;')}</pre></div>
<script src="${mermaidJs}"></script>
<script>
  mermaid.initialize({ startOnLoad: false, theme: 'base', fontFamily: 'Segoe UI, sans-serif',
    themeVariables: { primaryColor: '#e8f5ee', primaryBorderColor: '#2e9e6b', primaryTextColor: '#1f2328',
      lineColor: '#4b5563', clusterBkg: '#f8fafc', clusterBorder: '#cbd5e1', fontSize: '15px' },
    flowchart: { htmlLabels: true, curve: 'basis' } });
  window.__done = mermaid.run({ querySelector: '.mermaid' }).then(() => 'ok', (e) => 'error: ' + e.message);
</script></body></html>`;
const tmp = path.join(path.dirname(path.resolve(png)), '.mermaid-tmp.html');
fs.writeFileSync(tmp, html);
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(tmp).href);
const status = await page.evaluate(() => window.__done);
await page.locator('#box').screenshot({ path: png });
if (svg) fs.writeFileSync(svg, await page.locator('#box svg').evaluate((e) => e.outerHTML));
await browser.close();
fs.rmSync(tmp);
console.log(`mermaid: ${status} -> ${path.basename(png)}`);
if (status !== 'ok') process.exitCode = 1;
