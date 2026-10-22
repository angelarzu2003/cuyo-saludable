// Evidencia en el emulador Android: instala el APK, recorre la funcionalidad multimedia
// (cámara nativa, galería nativa, visor de foto y gráfica interactiva), toma capturas
// con `adb screencap` y graba el video con `adb shell screenrecord`.
//
// Requisitos: emulador encendido, APK compilado, API accesible desde el emulador
// (10.0.2.2 = la PC), una imagen en la galería del emulador y `npm i playwright-core`.
// Uso: ADB=<ruta adb> APK=<ruta apk> API_URL=http://10.0.2.2/proyecto/api node generar-evidencias-android.mjs <salida>
//
// Dentro de la app se controla el WebView con Playwright para Android (depuración del APK debug);
// la cámara y el selector de fotos son pantallas nativas de Android: se tocan con `input tap`
// buscando los botones con `uiautomator dump`.
import { _android as android } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] ?? 'multimedia';
const SHOTS = path.join(OUT, 'capturas-android');
const ADB = process.env.ADB ?? 'adb';
const APK = process.env.APK;
const API_URL = process.env.API_URL ?? 'http://10.0.2.2/proyecto/api';
const PACKAGE = 'com.cuyosaludable.app';
const VIDEO_ON_DEVICE = '/sdcard/cuyo-multimedia.mp4';

fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Pantallas nativas (uiautomator) ----------
function dumpUi() {
  adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
  return adb('shell', 'cat', '/sdcard/ui.xml');
}
function findNode(xml, predicate) {
  for (const match of xml.matchAll(/<node [^>]*>/g)) {
    const node = match[0];
    const attr = (name) => node.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '';
    const info = { text: attr('text'), desc: attr('content-desc'), id: attr('resource-id'), cls: attr('class'), bounds: attr('bounds') };
    if (predicate(info)) {
      const [x1, y1, x2, y2] = info.bounds.match(/\d+/g).map(Number);
      return { ...info, x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) };
    }
  }
  return null;
}
/** Espera un elemento nativo. Mientras espera, acepta diálogos típicos de primera vez. */
async function waitNative(description, predicate, timeout = 25000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const xml = dumpUi();
    const node = findNode(xml, predicate);
    if (node) {
      return node;
    }
    const dialog = findNode(xml, (n) => /^(next|siguiente|while using the app|mientras se usa la app|allow|permitir|ok|got it|entendido)$/i.test(n.text));
    if (dialog) adb('shell', 'input', 'tap', String(dialog.x), String(dialog.y));
    await sleep(800);
  }
  throw new Error(`No apareció en pantalla: ${description}`);
}
const tapAt = (node) => adb('shell', 'input', 'tap', String(node.x), String(node.y));
async function tapNative(description, predicate, timeout) {
  const node = await waitNative(description, predicate, timeout);
  tapAt(node);
  return node;
}

// ---------- Capturas ----------
const results = [];
let n = 0;
async function shot(name, note) {
  n++;
  const file = `${String(n).padStart(2, '0')}-${name}.png`;
  const png = execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 });
  fs.writeFileSync(path.join(SHOTS, file), png);
  results.push({ file, note });
  console.log(`📸 ${file}  ${note}`);
}

// ---------- Instalar y abrir la app ----------
if (APK) {
  adb('install', '-r', '-g', APK);
}
adb('shell', 'pm', 'clear', PACKAGE); // datos limpios: como recién instalada
adb('shell', 'settings', 'put', 'system', 'show_touches', '1'); // muestra los toques en el video
const recorder = spawn(ADB, ['shell', 'screenrecord', '--bit-rate', '8000000', '--time-limit', '170', VIDEO_ON_DEVICE], {
  env: { ...process.env, MSYS_NO_PATHCONV: '1' },
});
await sleep(1000);
adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
await sleep(4000);

// Conectar con el WebView de la app
const [device] = await android.devices();
const webView = await device.webView({ pkg: PACKAGE });
const page = await webView.page();
const visible = (selector, options) => page.locator(selector, options).filter({ visible: true });
const pause = (ms = 900) => sleep(ms);
async function tab(name) {
  const button = page.locator(`ion-tab-button[tab="${name}"]`);
  await button.click();
  await pause(400);
  await button.click();
  await pause(500);
}
async function dismissToasts() {
  await page.evaluate(() => document.querySelectorAll('ion-toast').forEach((t) => t.dismiss()));
}

try {
  // ===== Login: configurar el servidor (la PC vista desde el emulador) =====
  await visible('ion-button.server-button').waitFor();
  await pause(1200);
  await shot('apk-login', 'APK instalado en el emulador (Pixel 7, Android 16)');
  await visible('ion-button.server-button').click();
  await page.locator('ion-alert input').fill(API_URL);
  await pause(700);
  await page.locator('ion-alert button', { hasText: 'Guardar' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('ion-toast')].some((t) => t.message.includes('Conectado')), null, { timeout: 15000 });
  await pause(1200);
  await dismissToasts();

  await page.locator('ion-input input[type="email"]').fill('demo@correo.com');
  await page.locator('ion-input input[type="password"]').fill('123456');
  await page.locator('ion-button[type="submit"]').click();
  await page.waitForURL('**/tabs/cuyos');
  await visible('ion-item[detail]').first().waitFor();
  await pause(1500);

  // ===== Gráfica interactiva =====
  await visible('ion-item[detail]', { hasText: 'Pelusa' }).click();
  await visible('app-score-chart svg').waitFor();
  await pause(2200);
  await page.evaluate(() => {
    const chart = document.querySelector('app-score-chart');
    const content = document.querySelector('app-cuyo-detail ion-content');
    if (chart && content) content.scrollToPoint(0, chart.getBoundingClientRect().top - 90, 600);
  });
  await pause(1200);
  await shot('apk-grafica', 'Gráfica animada del puntaje en el emulador');
  await visible('app-score-chart g.point').first().click();
  await pause(1300);
  await shot('apk-grafica-punto', 'Punto tocado: detalle de esa evaluación');
  await visible('app-score-chart g.point').nth(3).click();
  await pause(1300);

  // ===== Cámara nativa =====
  await page.evaluate(() => document.querySelector('app-cuyo-detail ion-content')?.scrollToTop(400));
  await pause(600);
  await visible('ion-button:has(ion-icon[name="create-outline"])').click();
  await visible('.photo-button').waitFor();
  await pause(1000);
  await visible('.photo-button').click();
  await page.locator('ion-action-sheet').waitFor();
  await pause(1000);
  await shot('apk-menu-foto', 'Menú: tomar foto o elegir de la galería');
  await page.locator('ion-action-sheet button', { hasText: 'Tomar foto' }).click();

  const shutter = await waitNative('botón del obturador', (node) => /shutter/i.test(node.id) || /shutter|take photo|tomar foto/i.test(node.desc), 40000);
  await sleep(2500);
  await shot('apk-camara-nativa', 'Cámara nativa de Android: visor en vivo (escena virtual del emulador)');
  tapAt(shutter);
  await sleep(2000);
  await tapNative('confirmar la foto', (node) => /done_button|ok|confirm/i.test(node.id) || /^(done|ok|listo|aceptar)$/i.test(node.desc), 20000);
  await visible('.photo-button img').waitFor({ timeout: 20000 });
  await pause(1500);
  await shot('apk-foto-camara', 'Foto de la cámara nativa recortada en el formulario');

  // ===== Galería nativa (la reemplaza por la ilustración guardada en Pictures) =====
  const cameraPhoto = await visible('.photo-button img').getAttribute('src');
  await visible('.photo-button').click();
  await page.locator('ion-action-sheet').waitFor();
  await pause(800);
  await page.locator('ion-action-sheet button', { hasText: 'Elegir de la galería' }).click();
  const picked = await waitNative('la foto de la galería', (node) => /photo|foto|cuyo-coco/i.test(node.desc) && node.cls.includes('View'), 20000);
  await sleep(1500);
  await shot('apk-galeria-nativa', 'Selector de fotos del sistema (galería) con la imagen del cuyo');
  tapAt(picked);
  // Espera a que la foto cambie (la de la cámara ya estaba) y termine de procesarse
  await page.waitForFunction(
    (previous) => {
      const img = [...document.querySelectorAll('.photo-button img')].find((el) => el.offsetParent);
      return img && img.getAttribute('src') !== previous && !document.querySelector('.photo-button .processing');
    },
    cameraPhoto,
    { timeout: 20000 },
  );
  await pause(1500);
  await shot('apk-foto-galeria', 'Foto elegida de la galería, lista para guardar');

  await visible('ion-button[type="submit"]').click();
  await visible('.avatar.photo img').waitFor({ timeout: 20000 });
  await pause(1500);
  await dismissToasts();
  await pause(800);
  await shot('apk-detalle-foto', 'Detalle con la foto guardada en el servidor');

  await visible('.avatar.photo').click();
  await page.locator('ion-modal.photo-viewer .viewer img').waitFor();
  await pause(1500);
  await shot('apk-visor-foto', 'Visor de la foto a pantalla completa');
  await page.locator('ion-modal.photo-viewer .viewer').click();
  await pause(1000);

  await tab('cuyos');
  await pause(1500);
  await shot('apk-lista', 'Lista con la foto del cuyo');
  await pause(1500);
} catch (error) {
  console.error('❌', error);
  await shot('error', String(error.message ?? error).slice(0, 80));
  process.exitCode = 1;
} finally {
  fs.writeFileSync(path.join(OUT, 'capturas-android.json'), JSON.stringify(results, null, 2));
  await device.close().catch(() => {});
  adb('shell', 'pkill', '-INT', 'screenrecord');
  await sleep(3000);
  recorder.kill();
  adb('pull', VIDEO_ON_DEVICE, path.join(OUT, 'video-android.mp4'));
  adb('shell', 'settings', 'put', 'system', 'show_touches', '0');
  console.log('🎬 video:', path.join(OUT, 'video-android.mp4'));
}
