// Capturas de la funcionalidad multimedia en el navegador: cámara web, galería, visor de foto,
// gráfica interactiva y diseño responsivo (celular, tableta y PC).
// Requisitos: app + API corriendo (XAMPP), Microsoft Edge, `npm i playwright-core`, y dos imágenes:
//   <medios>/camara-cuyo.mjpeg (video falso para la cámara web) y <medios>/galeria-cuyo.jpg
// Uso: BASE_URL=http://localhost node generar-evidencias-web.mjs <salida> <medios>
import { chromium, devices } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const [OUT = 'multimedia', MEDIA = 'medios'] = process.argv.slice(2);
const SHOTS = path.join(OUT, 'capturas-web');
const BASE = process.env.BASE_URL ?? 'http://localhost';
const APP = `${BASE}/proyecto/app`;

fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

// Cámara falsa de Chromium: en lugar de una webcam, transmite la imagen del cuyo
const browser = await chromium.launch({
  channel: 'msedge',
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-video-capture=${path.resolve(MEDIA, 'camara-cuyo.mjpeg')}`,
  ],
});
const ctx = await browser.newContext({
  ...devices['Pixel 7'],
  serviceWorkers: 'block',
  permissions: ['camera'],
  recordVideo: { dir: path.join(OUT, '.video-web'), size: devices['Pixel 7'].viewport },
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const results = [];
let n = 0;
const pause = (ms = 700) => page.waitForTimeout(ms);
const visible = (selector, options) => page.locator(selector, options).filter({ visible: true });
async function shot(name, note) {
  n++;
  const file = `${String(n).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: path.join(SHOTS, file) });
  results.push({ file, note });
  console.log(`📸 ${file}  ${note}`);
}
async function tab(name) {
  const button = page.locator(`ion-tab-button[tab="${name}"]`);
  await button.tap();
  await pause(350);
  await button.tap();
  await pause(350);
}
async function dismissToasts() {
  await page.evaluate(() => document.querySelectorAll('ion-toast').forEach((t) => t.dismiss()));
  await pause(300);
}

try {
  // ===== Inicio de sesión =====
  await page.goto(`${APP}/login`);
  await page.locator('ion-input input[type="email"]').fill('demo@correo.com');
  await page.locator('ion-input input[type="password"]').fill('123456');
  await page.locator('ion-button[type="submit"]').tap();
  await page.waitForURL('**/tabs/cuyos');
  await visible('ion-item[detail]').first().waitFor();
  await pause(800);

  // ===== Gráfica interactiva =====
  await visible('ion-item[detail]', { hasText: 'Pelusa' }).tap();
  await visible('app-score-chart svg').waitFor();
  await pause(1600); // termina la animación de la línea
  await shot('grafica-evolucion', 'Gráfica animada del puntaje: franjas por nivel, promedio, mejor y tendencia');

  await visible('app-score-chart g.point').first().tap();
  await pause(600);
  await shot('grafica-punto-tocado', 'Al tocar un punto se resalta y aparece su detalle (0 pts, peligro)');

  await visible('app-score-chart g.point').nth(3).tap();
  await pause(600);
  await shot('grafica-otro-punto', 'Otro punto: 100 pts, excelente; botón "Ver" abre esa evaluación');

  // ===== Cámara =====
  await visible('ion-button:has(ion-icon[name="create-outline"])').tap();
  await visible('.photo-button').waitFor();
  await pause(500);
  await shot('formulario-sin-foto', 'Formulario: círculo con insignia de cámara para agregar la foto');

  await visible('.photo-button').tap();
  await page.locator('ion-action-sheet').waitFor();
  await pause(500);
  await shot('menu-foto', 'Menú de Ionic: tomar foto o elegir de la galería');

  await page.locator('ion-action-sheet button', { hasText: 'Tomar foto' }).tap();
  await page.locator('pwa-camera-modal-instance .shutter').waitFor({ timeout: 15000 });
  await pause(1500); // la cámara arranca y muestra la imagen
  await shot('camara-web', 'Cámara web (pwa-camera-modal de @capacitor/camera): vista previa en vivo');

  await page.locator('pwa-camera-modal-instance .shutter').tap();
  await page.locator('pwa-camera-modal-instance .accept-use').waitFor();
  await pause(600);
  await shot('foto-capturada', 'Foto tomada: repetir o usar');

  await page.locator('pwa-camera-modal-instance .accept-use').tap();
  await visible('.photo-button img').waitFor();
  await pause(700);
  await shot('formulario-con-foto', 'La foto se recortó en cuadrado (480x480 JPEG) y aparece en el formulario');

  await visible('ion-button[type="submit"]').tap();
  await visible('.avatar.photo img').waitFor();
  await dismissToasts();
  await pause(800);
  await shot('detalle-con-foto', 'Detalle: la foto guardada en el servidor junto a la gráfica');

  await visible('.avatar.photo').tap();
  await page.locator('ion-modal.photo-viewer .viewer img').waitFor();
  await pause(700);
  await shot('visor-foto', 'Visor a pantalla completa (toque para cerrar)');
  await page.locator('ion-modal.photo-viewer .viewer').tap();
  await pause(600);

  // ===== Galería =====
  await tab('cuyos');
  await visible('ion-item[detail]', { hasText: 'Coco' }).tap();
  await visible('ion-button:has(ion-icon[name="create-outline"])').tap();
  await visible('.photo-button').waitFor();
  await pause(400);
  await visible('.photo-button').tap();
  await page.locator('ion-action-sheet').waitFor();
  await pause(400);
  const chooser = page.waitForEvent('filechooser');
  await page.locator('ion-action-sheet button', { hasText: 'Elegir de la galería' }).tap();
  await (await chooser).setFiles(path.resolve(MEDIA, 'galeria-cuyo.jpg'));
  await visible('.photo-button img').waitFor();
  await pause(700);
  await shot('galeria-foto-elegida', 'Imagen elegida de la galería (recortada al centro)');
  await visible('ion-button[type="submit"]').tap();
  await visible('.avatar.photo img').waitFor();
  await dismissToasts();

  await tab('cuyos');
  await pause(900);
  await shot('lista-con-fotos', 'Lista de cuyos con sus fotos');

  // ===== Persistencia: las fotos se ven sin conexión =====
  await ctx.setOffline(true);
  await visible('ion-item[detail]', { hasText: 'Pelusa' }).tap();
  await visible('.avatar.photo img').waitFor();
  await pause(1600);
  await dismissToasts();
  await shot('sin-conexion-foto-y-grafica', 'Sin internet: foto y gráfica salen de la copia local');
  await ctx.setOffline(false);
  await pause(1500);
  await dismissToasts();

  // ===== Diseño responsivo =====
  for (const [name, size, note] of [
    ['tableta', { width: 1024, height: 768 }, 'Tableta horizontal: ficha y gráfica en dos columnas'],
    ['pc', { width: 1440, height: 900 }, 'PC: mismo diseño, contenido centrado con ancho máximo'],
  ]) {
    await page.setViewportSize(size);
    await pause(1200);
    await shot(name, note);
  }
} catch (error) {
  console.error('❌', error);
  await page.screenshot({ path: path.join(OUT, 'error-web.png') });
  process.exitCode = 1;
} finally {
  if (errors.length) console.log('Errores de la página:', errors);
  fs.writeFileSync(path.join(OUT, 'capturas-web.json'), JSON.stringify(results, null, 2));
  await ctx.close();
  await browser.close();
}
