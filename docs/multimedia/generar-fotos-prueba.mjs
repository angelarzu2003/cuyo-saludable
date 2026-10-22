// Genera fotos de prueba (ilustraciones propias de un cuyo) para la cámara simulada y la galería.
// Uso: node make-photos.mjs <carpetaSalida>
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

const cuyo = ({ fur, patch, bg1, bg2, flip }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="960" viewBox="0 0 1280 960">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient>
    <radialGradient id="fur" cx="0.45" cy="0.35" r="0.7"><stop offset="0" stop-color="${fur[0]}"/><stop offset="1" stop-color="${fur[1]}"/></radialGradient>
  </defs>
  <rect width="1280" height="960" fill="url(#sky)"/>
  <ellipse cx="640" cy="905" rx="760" ry="170" fill="#8bbf5a"/>
  <g stroke="#d9b45a" stroke-width="7" stroke-linecap="round" opacity="0.9">
    ${Array.from({ length: 70 }, (_, i) => {
      const x = 120 + ((i * 97) % 1040);
      const y = 760 + ((i * 37) % 120);
      const a = ((i * 53) % 60) - 30;
      return `<line x1="${x}" y1="${y}" x2="${x + a * 2}" y2="${y + 40}"/>`;
    }).join('')}
  </g>
  <g transform="${flip ? 'translate(1280,0) scale(-1,1)' : ''}">
    <ellipse cx="640" cy="790" rx="330" ry="40" fill="#000" opacity="0.15"/>
    <ellipse cx="610" cy="560" rx="340" ry="230" fill="url(#fur)"/>
    <ellipse cx="520" cy="520" rx="150" ry="130" fill="${patch}" opacity="0.9"/>
    <ellipse cx="860" cy="530" rx="190" ry="170" fill="url(#fur)"/>
    <ellipse cx="890" cy="420" rx="70" ry="52" fill="${fur[1]}" transform="rotate(-25 890 420)"/>
    <ellipse cx="890" cy="425" rx="42" ry="28" fill="#f2a7a7" transform="rotate(-25 890 425)"/>
    <ellipse cx="760" cy="410" rx="62" ry="46" fill="${fur[1]}" transform="rotate(20 760 410)"/>
    <circle cx="930" cy="520" r="30" fill="#1f1308"/>
    <circle cx="940" cy="508" r="10" fill="#fff"/>
    <ellipse cx="1030" cy="585" rx="26" ry="18" fill="#c46b6b"/>
    <path d="M1000 615 q22 20 44 0" stroke="#5a3a20" stroke-width="6" fill="none" stroke-linecap="round"/>
    <g stroke="#4a3220" stroke-width="3" opacity="0.7">
      <line x1="1010" y1="595" x2="1110" y2="575"/><line x1="1010" y1="603" x2="1115" y2="605"/>
      <line x1="1000" y1="598" x2="930" y2="585"/>
    </g>
    <ellipse cx="760" cy="770" rx="55" ry="26" fill="#f0c8a8"/>
    <ellipse cx="470" cy="770" rx="60" ry="26" fill="#f0c8a8"/>
    <ellipse cx="990" cy="700" rx="70" ry="30" fill="#78b24a" transform="rotate(-15 990 700)"/>
    <path d="M940 708 L1050 690" stroke="#4f8a2b" stroke-width="5"/>
  </g>
</svg>`;

const photos = {
  'camara-cuyo.jpg': cuyo({ fur: ['#c98a4b', '#8a5326'], patch: '#fff4e6', bg1: '#cfe8ff', bg2: '#f4f9ff', flip: false }),
  'galeria-cuyo.jpg': cuyo({ fur: ['#f2f2f2', '#c9c9c9'], patch: '#2b2b2b', bg1: '#ffe9c7', bg2: '#fff8ec', flip: true }),
};

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
for (const [name, svg] of Object.entries(photos)) {
  await page.setContent(`<body style="margin:0">${svg}</body>`);
  await page.screenshot({ path: path.join(out, name), type: 'jpeg', quality: 90 });
  console.log('foto:', name);
}
// Video falso para la cámara de Chromium: varios cuadros JPEG seguidos (formato MJPEG)
const frame = fs.readFileSync(path.join(out, 'camara-cuyo.jpg'));
fs.writeFileSync(path.join(out, 'camara-cuyo.mjpeg'), Buffer.concat(Array(30).fill(frame)));
await browser.close();
