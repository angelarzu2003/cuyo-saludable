// Demostración completa de la versión 2.0 en el emulador Android (video + capturas):
// login -> CRUD remoto con foto de la galería -> evaluar dieta y gráfica -> modo avión (cambios offline)
// -> reconexión y sincronización automática -> eliminar -> Perfil.
//
// Requisitos: emulador encendido con el APK instalado, API accesible desde el emulador (10.0.2.2 = la PC),
// una imagen en la galería del emulador y `npm i playwright-core`.
// Uso: ADB=<ruta adb> ANDROID_SERIAL=emulator-5554 API_URL=http://10.0.2.2/proyecto/api node generar-demo-android.mjs <salida>
import { _android as android } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] ?? 'v2';
const SHOTS = path.join(OUT, 'capturas');
const ADB = process.env.ADB ?? 'adb';
const API_URL = process.env.API_URL ?? 'http://10.0.2.2/proyecto/api';
const PACKAGE = 'com.cuyosaludable.app';
const VIDEO_ON_DEVICE = '/sdcard/cuyo-saludable-v2.mp4';

fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Pantallas nativas ----------
// La galería es una pantalla de Android, fuera del WebView. El selector de fotos (Compose) no expone
// sus miniaturas, así que se espera a que cargue y se toca la primera miniatura por su posición.
let device;
const airplane = (on) => adb('shell', 'cmd', 'connectivity', 'airplane-mode', on ? 'enable' : 'disable');

// ---------- Capturas ----------
const results = [];
let n = 0;
async function shot(name, note) {
  n++;
  const file = `${String(n).padStart(2, '0')}-${name}.png`;
  fs.writeFileSync(path.join(SHOTS, file), execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }));
  results.push({ file, note });
  console.log(`  ${file}  ${note}`);
}

// ---------- Abrir la app limpia y grabar ----------
airplane(false);
adb('shell', 'pm', 'clear', PACKAGE);
adb('shell', 'settings', 'put', 'system', 'show_touches', '1');
const recorder = spawn(ADB, ['shell', 'screenrecord', '--bit-rate', '6000000', '--time-limit', '178', VIDEO_ON_DEVICE], { env });
await sleep(1000);
adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
await sleep(4000);

// Con varios dispositivos conectados, ANDROID_SERIAL elige cuál (adb también lo respeta)
const devices = await android.devices();
device = devices.find((d) => d.serial() === process.env.ANDROID_SERIAL) ?? devices[0];
const page = await (await device.webView({ pkg: PACKAGE })).page();
const visible = (selector, options) => page.locator(selector, options).filter({ visible: true });
const pause = (ms = 900) => sleep(ms);
const dismissToasts = () => page.evaluate(() => document.querySelectorAll('ion-toast').forEach((t) => t.dismiss()));
const toast = (text, timeout = 25000) =>
  page.waitForFunction((t) => [...document.querySelectorAll('ion-toast')].some((e) => e.message.includes(t)), text, { timeout });
async function tab(name) {
  const button = page.locator(`ion-tab-button[tab="${name}"]`);
  await button.click();
  await pause(400);
  await button.click();
  await pause(600);
}

try {
  // ===== 1. Login (configurar servidor) =====
  await visible('ion-button.server-button').waitFor();
  await pause(1500);
  await shot('login', 'APK v2.0 en el emulador: login con servidor configurable');
  await visible('ion-button.server-button').click();
  await page.locator('ion-alert input').fill(API_URL);
  await page.locator('ion-alert button', { hasText: 'Guardar' }).click();
  await toast('Conectado');
  await pause(1200);
  await dismissToasts();
  await page.locator('ion-input input[type="email"]').fill('demo@correo.com');
  await page.locator('ion-input input[type="password"]').fill('123456');
  await page.locator('ion-button[type="submit"]').click();
  await page.waitForURL('**/tabs/cuyos');
  await visible('ion-item[detail]').first().waitFor();
  await pause(1500);
  await shot('lista', 'Lista de cuyos desde la API (GET /cuyos)');

  // ===== 2. CREATE con foto de la galería =====
  await visible('ion-fab-button').click();
  await visible('ion-input[formControlName="name"] input').waitFor();
  await pause(600);
  await visible('.photo-button').click();
  await page.locator('ion-action-sheet').waitFor();
  await pause(900);
  await page.locator('ion-action-sheet button', { hasText: 'Elegir de la galería' }).click();
  await sleep(6000); // el selector de fotos del sistema tarda en abrir en el emulador
  await shot('galeria', 'Galería del sistema (elemento multimedia)');
  // Con el emulador cargado un toque se puede perder: se repite hasta que la app vuelve al frente
  for (let i = 0; i < 6; i++) {
    adb('shell', 'input', 'tap', '180', '1400');
    await sleep(4000);
    if (adb('shell', 'dumpsys', 'window').match(/mCurrentFocus=.*com\.cuyosaludable\.app/)) break;
  }
  await page.waitForFunction(() => [...document.querySelectorAll('.photo-button img')].some((i) => i.offsetParent) && !document.querySelector('.photo-button .processing'), null, { timeout: 40000 });
  await visible('ion-input[formControlName="name"] input').fill('Copito');
  await visible('ion-segment-button[value="macho"]').click();
  await visible('ion-input[formControlName="age_months"] input').fill('3');
  await visible('ion-input[formControlName="weight_g"] input').fill('450');
  await pause(1000);
  await shot('crear', 'CREATE: formulario con foto (POST /cuyos)');
  await visible('ion-button[type="submit"]').click();
  await visible('ion-content h1', { hasText: 'Copito' }).waitFor({ timeout: 20000 });
  await pause(1500);
  await dismissToasts();
  await shot('detalle', 'Detalle del cuyo creado con su foto');

  // ===== 3. Evaluar la dieta =====
  await visible('ion-button', { hasText: 'Evaluar su dieta' }).click();
  await visible('.food-card').first().waitFor();
  for (const [food, times] of [['Heno', 3], ['Agua fresca', 1], ['Pimiento', 2], ['Perejil', 2], ['Pellets', 1]]) {
    const add = visible('.food-card', { hasText: food }).locator('ion-button:has(ion-icon[name="add-circle"])');
    for (let i = 0; i < times; i++) await add.click();
  }
  await pause(800);
  await visible('ion-footer ion-button', { hasText: 'Evaluar' }).click();
  await page.locator('ion-modal app-diet-result').waitFor({ timeout: 20000 });
  await pause(1800);
  await shot('resultado', 'Resultado de la evaluación (POST /evaluations)');
  await page.locator('ion-modal ion-button', { hasText: 'Cerrar' }).click();
  await pause(800);

  // ===== 4. Gráfica de Pelusa =====
  await tab('cuyos');
  await visible('ion-item[detail]', { hasText: 'Pelusa' }).click();
  await visible('app-score-chart svg').waitFor();
  await pause(1200);
  await page.evaluate(() => {
    const chart = document.querySelector('app-score-chart');
    const content = [...document.querySelectorAll('app-cuyo-detail ion-content')].find((c) => c.offsetParent);
    if (chart && content) content.scrollToPoint(0, chart.getBoundingClientRect().top - 90, 600);
  });
  await pause(1500);
  await visible('app-score-chart g.point').first().click();
  await pause(1200);
  await shot('grafica', 'Gráfica interactiva: punto tocado');

  // ===== 5. UPDATE =====
  await page.evaluate(() => [...document.querySelectorAll('app-cuyo-detail ion-content')].find((c) => c.offsetParent)?.scrollToTop(300));
  await pause(500);
  await visible('ion-button:has(ion-icon[name="create-outline"])').click();
  await visible('ion-input[formControlName="weight_g"] input').waitFor();
  await pause(700);
  await visible('ion-input[formControlName="weight_g"] input').fill('980');
  await visible('ion-button[type="submit"]').click();
  await toast('Cuyo actualizado');
  await pause(1200);
  await dismissToasts();
  await shot('editado', 'UPDATE: peso actualizado (PUT /cuyos/1)');

  // ===== 6. Modo avión: trabajar sin conexión =====
  airplane(true);
  await page.waitForFunction(() => document.body.classList.contains('app-offline'), null, { timeout: 30000 });
  await pause(2000);
  await shot('sin-conexion', 'Modo avión: barra gris, franja "Sin internet"');
  await dismissToasts();
  await tab('cuyos');
  await visible('ion-item[detail]', { hasText: 'Coco' }).click();
  await visible('ion-button:has(ion-icon[name="create-outline"])').click();
  await visible('ion-input[formControlName="weight_g"] input').waitFor();
  await pause(700);
  await visible('ion-input[formControlName="weight_g"] input').fill('700');
  await visible('ion-button[type="submit"]').click();
  await toast('Guardado en el dispositivo');
  await pause(1500);
  await dismissToasts();
  await tab('cuyos');
  await pause(1500);
  await shot('cambio-offline', 'Cambio guardado en el dispositivo: "Sin sincronizar"');

  // ===== 7. Reconexión y sincronización automática =====
  airplane(false);
  await toast('Se sincronizaron', 60000);
  await pause(800);
  await shot('sincronizado', 'Vuelve la conexión: se sincroniza solo');
  await dismissToasts();
  await pause(1500);

  // ===== 8. DELETE =====
  await visible('ion-item[detail]', { hasText: 'Copito' }).click();
  await visible('ion-content h1', { hasText: 'Copito' }).waitFor();
  await pause(800);
  await page.evaluate(() => [...document.querySelectorAll('app-cuyo-detail ion-content')].find((c) => c.offsetParent)?.scrollToBottom(500));
  await pause(800);
  await visible('ion-button', { hasText: 'Eliminar cuyo' }).click();
  await page.locator('ion-alert').waitFor();
  await pause(1000);
  await shot('eliminar', 'DELETE: confirmación antes de eliminar');
  await page.locator('ion-alert .alert-button-role-destructive').click();
  await toast('Cuyo eliminado');
  await pause(1500);
  await dismissToasts();

  // ===== 9. Perfil =====
  await tab('perfil');
  await pause(1200);
  await page.evaluate(() => [...document.querySelectorAll('app-profile ion-content')].find((c) => c.offsetParent)?.scrollToBottom(500));
  await pause(1200);
  await shot('perfil', 'Perfil: conexión, sincronización, servidor y versión 2.0.0');
} catch (error) {
  console.error('ERROR', error);
  await shot('error', String(error.message ?? error).slice(0, 80));
  process.exitCode = 1;
} finally {
  airplane(false);
  fs.writeFileSync(path.join(OUT, 'capturas.json'), JSON.stringify(results, null, 2));
  await device.close().catch(() => {});
  try {
    adb('shell', 'pkill', '-INT', 'screenrecord');
  } catch {
    // La grabación ya terminó sola (límite de tiempo de screenrecord): no hay nada que detener
  }
  await sleep(3000);
  recorder.kill();
  adb('pull', VIDEO_ON_DEVICE, path.join(OUT, 'demo-cuyo-saludable-v2.mp4'));
  adb('shell', 'settings', 'put', 'system', 'show_touches', '0');
}
// La conexión de Playwright con el dispositivo puede quedar abierta y el proceso no terminaría: se cierra aquí
process.exit(process.exitCode ?? 0);
